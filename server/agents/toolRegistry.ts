import crypto from 'crypto';
import type Database from 'better-sqlite3';
import { z } from 'zod';
import type { AgentType, BudgetAllocation, Expense } from '../../src/shared/types.ts';
import { calculateBudgetSummary, validateBudgetAllocations } from '../services/budgetService.ts';
import { getFullConferencePlan } from '../services/eventRepository.ts';
import { reconcileEventRegistrationCategories } from '../services/registrationService.ts';
import {
  intervalsOverlap,
  loadEventSnapshotForValidation,
  runDeterministicValidation,
} from '../services/validationService.ts';

export type GuardrailCategory = 'delete' | 'cancellation' | 'expense' | 'publish';

export interface ToolExecutionOutcome {
  ok: boolean;
  requiresApproval?: boolean;
  approvalCategory?: GuardrailCategory;
  impactSummary?: string;
  riskAssessment?: string;
  rowsAffected: number;
  data: Record<string, unknown>;
  error?: string;
}

export interface ToolDefinition<T extends z.ZodTypeAny = z.ZodTypeAny> {
  name: string;
  description: string;
  requiresApproval: boolean;
  approvalCategory?: GuardrailCategory;
  schema: T;
  summarizeImpact?: (args: z.infer<T>, db: Database.Database, eventId: string) => { impact: string; risk: string };
  execute: (args: z.infer<T>, db: Database.Database, eventId: string, agent: AgentType) => ToolExecutionOutcome;
}

function uid(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
}

// ---------- Zod Schemas for every backend tool ----------

const EmptySchema = z.object({});

const CreateEventToolSchema = z.object({
  name: z.string().min(2).max(160),
  organization: z.string().min(2).max(160).default('ConferencePilot Operations'),
  description: z.string().min(4).max(3000),
  category: z.string().min(2).max(80).default('Technology'),
  format: z.enum(['In-person', 'Virtual', 'Hybrid']).default('Hybrid'),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  timezone: z.string().default('Asia/Kolkata'),
  expected_attendees: z.number().int().min(1).max(200000).default(250),
  total_budget: z.number().min(0).max(1000000000).default(500000),
  currency: z.enum(['INR', 'USD']).default('INR'),
  venue_name: z.string().min(2).max(160).default('Main Convention Center'),
  venue_capacity: z.number().int().min(1).max(250000).default(400),
});

const UpdateEventToolSchema = z.object({
  name: z.string().min(2).max(160).optional(),
  description: z.string().min(2).max(3000).optional(),
  expected_attendees: z.number().int().min(1).max(200000).optional(),
  venue_name: z.string().min(2).max(160).optional(),
  venue_capacity: z.number().int().min(1).max(250000).optional(),
  timezone: z.string().min(2).max(80).optional(),
});

const PublishEventToolSchema = z.object({
  releaseNotes: z.string().min(3).max(500).default('Publishing validated conference schedule and public agenda.'),
});

const CreateSessionToolSchema = z.object({
  title: z.string().min(2).max(180),
  description: z.string().max(1000).default('Scheduled by Workhorse autonomous agent.'),
  track_id: z.string().nullable().optional(),
  speaker_id: z.string().nullable().optional(),
  room_id: z.string().nullable().optional(),
  session_type: z
    .enum([
      'Opening Keynote',
      'Closing Keynote',
      'Technical Talk',
      'Panel Discussion',
      'Workshop',
      'Fireside Chat',
      'Networking',
      'Break',
      'Meal',
      'Registration',
      'Q&A',
    ])
    .default('Technical Talk'),
  start_time: z.string().min(10),
  end_time: z.string().min(10),
  expected_attendees: z.number().int().min(0).default(100),
});

const AssignSpeakerToolSchema = z.object({
  session_id: z.string().min(2),
  speaker_id: z.string().min(2),
});

const AssignRoomToolSchema = z.object({
  session_id: z.string().min(2),
  room_id: z.string().min(2),
});

const UpdateScheduleToolSchema = z.object({
  session_id: z.string().min(2),
  start_time: z.string().optional(),
  end_time: z.string().optional(),
  room_id: z.string().nullable().optional(),
  speaker_id: z.string().nullable().optional(),
  title: z.string().min(2).optional(),
  status: z.enum(['Scheduled', 'Draft', 'Conflict']).optional(),
});

const DeleteSessionToolSchema = z.object({
  session_id: z.string().min(2),
  reason: z.string().min(3).max(400).default('Organizer requested session removal.'),
});

const CancelSpeakerToolSchema = z.object({
  speaker_id: z.string().min(2),
  reason: z.string().min(3).max(400).default('Speaker cancellation logged.'),
});

const UpdateExpenseToolSchema = z.object({
  category: z.string().min(1).max(100),
  amount: z.number().positive(),
  description: z.string().min(2).max(300),
  expense_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  adjust_estimated_amount: z.number().min(0).optional(),
});

const ManageRegistrationToolSchema = z.object({
  action: z.enum(['register_attendee', 'check_in_attendee', 'update_category_capacity']),
  name: z.string().min(2).max(120).optional(),
  email: z.string().email().optional(),
  category: z.enum(['General', 'VIP', 'Student', 'Speaker', 'Sponsor', 'Media', 'Staff']).default('General'),
  ticket_type: z.string().default('Standard Pass'),
  attendee_id: z.string().optional(),
  new_capacity: z.number().int().min(1).optional(),
});

const CreateTaskToolSchema = z.object({
  title: z.string().min(2).max(160),
  description: z.string().max(1000).default(''),
  department: z.string().default('Operations'),
  assigned_role: z.string().default('Coordinator'),
  priority: z.enum(['Critical', 'High', 'Medium', 'Low']).default('High'),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notes: z.string().default(''),
});

const UpdateTaskStatusToolSchema = z.object({
  task_id: z.string().min(2),
  status: z.enum(['Not Started', 'In Progress', 'Completed', 'Blocked']),
  notes: z.string().optional(),
});

// ---------- Tool Implementations ----------

export const BACKEND_TOOLS: Record<string, ToolDefinition<any>> = {
  inspect_event_state: {
    name: 'inspect_event_state',
    description: 'Inspect current conference metadata, session count, speaker roster, room capacity, tasks, budget, and open conflicts.',
    requiresApproval: false,
    schema: EmptySchema,
    execute: (_args, db, eventId) => {
      const plan = getFullConferencePlan(db, eventId);
      if (!plan) {
        return { ok: false, rowsAffected: 0, data: {}, error: `Event ${eventId} not found.` };
      }
      return {
        ok: true,
        rowsAffected: 0,
        data: {
          eventName: plan.event.name,
          status: plan.event.status,
          validationStatus: plan.validation.decision,
          dates: `${plan.event.start_date} to ${plan.event.end_date}`,
          expectedAttendees: plan.event.expected_attendees,
          venueCapacity: plan.event.venue_capacity,
          sessionsCount: plan.sessions.length,
          speakersCount: plan.speakers.length,
          declinedSpeakers: plan.speakers.filter((s) => s.confirmation_status === 'Declined').map((s) => ({ id: s.id, name: s.name })),
          roomsCount: plan.rooms.length,
          tasksOpen: plan.tasks.filter((t) => t.status !== 'Completed').length,
          criticalConflicts: plan.validation.summary.critical,
          warningCount: plan.validation.summary.high + plan.validation.summary.medium,
          budgetRemaining: plan.budgetSummary.remainingBudget,
          currency: plan.event.currency,
        },
      };
    },
  },

  create_event: {
    name: 'create_event',
    description: 'Create a new conference record in SQLite.',
    requiresApproval: false,
    schema: CreateEventToolSchema,
    execute: (args, db) => {
      if (args.end_date < args.start_date) {
        return { ok: false, rowsAffected: 0, data: {}, error: 'end_date must be on or after start_date.' };
      }
      const id = uid('evt');
      const now = new Date().toISOString();
      const s = Date.parse(`${args.start_date}T00:00:00Z`);
      const e = Date.parse(`${args.end_date}T00:00:00Z`);
      const duration = Math.max(1, Math.floor((e - s) / 86400000) + 1);
      const defaultConfig = {
        organizationName: args.organization,
        startTime: '09:00',
        endTime: '18:00',
        maxRegistrationCapacity: args.venue_capacity,
        attendeeBreakdown: {
          vip: Math.round(args.expected_attendees * 0.1),
          general: Math.round(args.expected_attendees * 0.7),
          student: Math.round(args.expected_attendees * 0.1),
          speaker: Math.round(args.expected_attendees * 0.05),
          staff: Math.max(5, Math.round(args.expected_attendees * 0.05)),
        },
        registrationType: 'Mixed',
        speakerCounts: { total: 8, keynote: 2, guest: 4, panelist: 1, workshopInstructor: 1 },
        defaultSessionDuration: 45,
        trackNames: ['Main Track', 'Technical Deep Dive'],
        roomSummary: {
          conferenceRooms: 2,
          auditoriums: 1,
          workshopRooms: 1,
          mainStage: true,
          breakoutRooms: 1,
          networkingArea: true,
          diningArea: true,
          accessibility: ['Step-free access'],
          equipment: ['Projector', 'Microphone'],
          internetMbps: 1000,
        },
        budgetOverrides: {},
        additionalInstructions: args.description,
      };
      db.prepare(
        `INSERT INTO events (
          id, name, organization, description, category, format, start_date, end_date,
          timezone, duration, expected_attendees, total_budget, currency, venue_name,
          venue_capacity, configuration_json, status, validation_status, is_demo, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Draft', 'PENDING', 0, ?, ?)`
      ).run(
        id,
        args.name,
        args.organization,
        args.description,
        args.category,
        args.format,
        args.start_date,
        args.end_date,
        args.timezone,
        duration,
        args.expected_attendees,
        args.total_budget,
        args.currency,
        args.venue_name,
        args.venue_capacity,
        JSON.stringify(defaultConfig),
        now,
        now
      );
      return { ok: true, rowsAffected: 1, data: { createdEventId: id, name: args.name } };
    },
  },

  update_event: {
    name: 'update_event',
    description: 'Update non-destructive conference metadata (name, description, expected_attendees, venue_name, venue_capacity, timezone).',
    requiresApproval: false,
    schema: UpdateEventToolSchema,
    execute: (args, db, eventId) => {
      const info = db
        .prepare(
          `UPDATE events SET
            name = COALESCE(?, name),
            description = COALESCE(?, description),
            expected_attendees = COALESCE(?, expected_attendees),
            venue_name = COALESCE(?, venue_name),
            venue_capacity = COALESCE(?, venue_capacity),
            timezone = COALESCE(?, timezone),
            updated_at = ?
           WHERE id = ?`
        )
        .run(
          args.name ?? null,
          args.description ?? null,
          args.expected_attendees ?? null,
          args.venue_name ?? null,
          args.venue_capacity ?? null,
          args.timezone ?? null,
          new Date().toISOString(),
          eventId
        );
      if (info.changes === 0) {
        return { ok: false, rowsAffected: 0, data: {}, error: `Event ${eventId} not found.` };
      }
      return { ok: true, rowsAffected: info.changes, data: { eventId, updatedFields: Object.keys(args) } };
    },
  },

  publish_event: {
    name: 'publish_event',
    description: 'Publish and lock the conference agenda externally after verifying validation checks (requires organizer approval).',
    requiresApproval: true,
    approvalCategory: 'publish',
    schema: PublishEventToolSchema,
    summarizeImpact: (args, db, eventId) => {
      const snap = loadEventSnapshotForValidation(db, eventId);
      const report = snap ? runDeterministicValidation(snap) : null;
      return {
        impact: `Publish "${snap?.event.name ?? eventId}" with ${snap?.sessions.length ?? 0} sessions as Approved (${args.releaseNotes}).`,
        risk:
          report && report.summary.critical > 0
            ? `Critical conflicts detected (${report.summary.critical}); publishing before resolution will fail deterministic audit.`
            : `Agenda passes critical checks (${report?.summary.high ?? 0} high/medium warnings). Publishing updates public status.`,
      };
    },
    execute: (args, db, eventId, agent) => {
      const snap = loadEventSnapshotForValidation(db, eventId);
      if (!snap) {
        return { ok: false, rowsAffected: 0, data: {}, error: 'Event not found.' };
      }
      const report = runDeterministicValidation(snap);
      if (report.summary.critical > 0) {
        return {
          ok: false,
          rowsAffected: 0,
          data: { criticalConflicts: report.summary.critical },
          error: `Cannot publish event with ${report.summary.critical} unresolved critical conflict(s).`,
        };
      }
      const now = new Date().toISOString();
      const info = db
        .prepare(`UPDATE events SET status = 'Approved', validation_status = ?, updated_at = ? WHERE id = ?`)
        .run(report.decision, now, eventId);
      db.prepare(
        `INSERT INTO revisions (id, event_id, revision_number, changed_section, previous_value_json, new_value_json, reason, responsible_agent, validation_status, created_at)
         VALUES (?, ?, (SELECT COALESCE(MAX(revision_number), 0) + 1 FROM revisions WHERE event_id = ?), 'Event Publication', ?, ?, ?, ?, ?, ?)`
      ).run(
        uid('rev'),
        eventId,
        eventId,
        JSON.stringify({ status: snap.event.status }),
        JSON.stringify({ status: 'Approved', releaseNotes: args.releaseNotes }),
        args.releaseNotes,
        agent,
        report.decision,
        now
      );
      return {
        ok: true,
        rowsAffected: info.changes,
        data: { status: 'Approved', validationStatus: report.decision, releaseNotes: args.releaseNotes },
      };
    },
  },

  create_session: {
    name: 'create_session',
    description: 'Create a new conference session within event dates and verify schedule/room/speaker validity.',
    requiresApproval: false,
    schema: CreateSessionToolSchema,
    execute: (args, db, eventId) => {
      const snap = loadEventSnapshotForValidation(db, eventId);
      if (!snap) return { ok: false, rowsAffected: 0, data: {}, error: 'Event not found.' };

      if (args.end_time <= args.start_time) {
        return { ok: false, rowsAffected: 0, data: {}, error: 'Session end_time must be after start_time.' };
      }
      if (args.track_id && !snap.tracks.some((t) => t.id === args.track_id)) {
        return { ok: false, rowsAffected: 0, data: {}, error: `Track ${args.track_id} does not belong to event.` };
      }
      if (args.speaker_id && !snap.speakers.some((s) => s.id === args.speaker_id)) {
        return { ok: false, rowsAffected: 0, data: {}, error: `Speaker ${args.speaker_id} does not belong to event.` };
      }
      if (args.room_id && !snap.rooms.some((r) => r.id === args.room_id)) {
        return { ok: false, rowsAffected: 0, data: {}, error: `Room ${args.room_id} does not belong to event.` };
      }

      const id = uid('ses');
      db.prepare(
        `INSERT INTO sessions (id, event_id, track_id, speaker_id, room_id, title, description, session_type, start_time, end_time, expected_attendees, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Scheduled')`
      ).run(
        id,
        eventId,
        args.track_id ?? snap.tracks[0]?.id ?? null,
        args.speaker_id ?? null,
        args.room_id ?? snap.rooms[0]?.id ?? null,
        args.title,
        args.description,
        args.session_type,
        args.start_time,
        args.end_time,
        args.expected_attendees
      );

      const postSnap = loadEventSnapshotForValidation(db, eventId)!;
      const report = runDeterministicValidation(postSnap);
      return {
        ok: true,
        rowsAffected: 1,
        data: { sessionId: id, title: args.title, criticalConflicts: report.summary.critical },
      };
    },
  },

  assign_speaker: {
    name: 'assign_speaker',
    description: 'Assign a confirmed/invited non-declined speaker to an existing session in this conference.',
    requiresApproval: false,
    schema: AssignSpeakerToolSchema,
    execute: (args, db, eventId) => {
      const session = db
        .prepare('SELECT * FROM sessions WHERE id = ? AND event_id = ?')
        .get(args.session_id, eventId) as { id: string; title: string; start_time: string; end_time: string } | undefined;
      if (!session) {
        return { ok: false, rowsAffected: 0, data: {}, error: `Session ${args.session_id} not found for this conference.` };
      }
      const speaker = db
        .prepare('SELECT * FROM speakers WHERE id = ? AND event_id = ?')
        .get(args.speaker_id, eventId) as { id: string; name: string; confirmation_status: string } | undefined;
      if (!speaker) {
        return { ok: false, rowsAffected: 0, data: {}, error: `Speaker ${args.speaker_id} not found for this conference.` };
      }
      if (speaker.confirmation_status === 'Declined') {
        return { ok: false, rowsAffected: 0, data: {}, error: `Speaker ${speaker.name} has status Declined and cannot be assigned.` };
      }

      const snap = loadEventSnapshotForValidation(db, eventId)!;
      const clash = snap.sessions.find(
        (s) =>
          s.id !== session.id &&
          s.status !== 'Cancelled' &&
          s.speaker_id === speaker.id &&
          intervalsOverlap(s.start_time, s.end_time, session.start_time, session.end_time)
      );
      if (clash) {
        return {
          ok: false,
          rowsAffected: 0,
          data: { conflictingSessionId: clash.id, conflictingSessionTitle: clash.title },
          error: `${speaker.name} is already scheduled in "${clash.title}" during that time window.`,
        };
      }

      const info = db
        .prepare('UPDATE sessions SET speaker_id = ? WHERE id = ? AND event_id = ?')
        .run(speaker.id, session.id, eventId);
      return {
        ok: true,
        rowsAffected: info.changes,
        data: { sessionId: session.id, sessionTitle: session.title, assignedSpeakerId: speaker.id, assignedSpeakerName: speaker.name },
      };
    },
  },

  assign_room: {
    name: 'assign_room',
    description: 'Assign a venue room to a session after verifying capacity and availability.',
    requiresApproval: false,
    schema: AssignRoomToolSchema,
    execute: (args, db, eventId) => {
      const session = db
        .prepare('SELECT * FROM sessions WHERE id = ? AND event_id = ?')
        .get(args.session_id, eventId) as { id: string; title: string; start_time: string; end_time: string; expected_attendees: number } | undefined;
      if (!session) {
        return { ok: false, rowsAffected: 0, data: {}, error: `Session ${args.session_id} not found for this conference.` };
      }
      const room = db
        .prepare('SELECT * FROM rooms WHERE id = ? AND event_id = ?')
        .get(args.room_id, eventId) as { id: string; name: string; capacity: number } | undefined;
      if (!room) {
        return { ok: false, rowsAffected: 0, data: {}, error: `Room ${args.room_id} not found for this conference.` };
      }
      if (room.capacity < session.expected_attendees) {
        return {
          ok: false,
          rowsAffected: 0,
          data: { roomCapacity: room.capacity, expectedAttendees: session.expected_attendees },
          error: `Room ${room.name} (cap ${room.capacity}) cannot fit ${session.expected_attendees} expected attendees.`,
        };
      }
      const snap = loadEventSnapshotForValidation(db, eventId)!;
      const roomClash = snap.sessions.find(
        (s) =>
          s.id !== session.id &&
          s.status !== 'Cancelled' &&
          s.room_id === room.id &&
          intervalsOverlap(s.start_time, s.end_time, session.start_time, session.end_time)
      );
      if (roomClash) {
        return {
          ok: false,
          rowsAffected: 0,
          data: { conflictingSessionId: roomClash.id },
          error: `Room ${room.name} is already occupied by "${roomClash.title}".`,
        };
      }

      const info = db.prepare('UPDATE sessions SET room_id = ? WHERE id = ? AND event_id = ?').run(room.id, session.id, eventId);
      return { ok: true, rowsAffected: info.changes, data: { sessionId: session.id, roomId: room.id, roomName: room.name } };
    },
  },

  update_schedule: {
    name: 'update_schedule',
    description: 'Update time window, title, room, or speaker on a session inside this conference (or resolve schedule conflicts).',
    requiresApproval: false,
    schema: UpdateScheduleToolSchema,
    execute: (args, db, eventId) => {
      const existing = db
        .prepare('SELECT * FROM sessions WHERE id = ? AND event_id = ?')
        .get(args.session_id, eventId) as { id: string; start_time: string; end_time: string } | undefined;
      if (!existing) {
        return { ok: false, rowsAffected: 0, data: {}, error: `Session ${args.session_id} not found for this conference.` };
      }
      const nextStart = args.start_time ?? existing.start_time;
      const nextEnd = args.end_time ?? existing.end_time;
      if (nextEnd <= nextStart) {
        return { ok: false, rowsAffected: 0, data: {}, error: 'end_time must be after start_time.' };
      }

      if (args.room_id) {
        const rm = db.prepare('SELECT id FROM rooms WHERE id = ? AND event_id = ?').get(args.room_id, eventId);
        if (!rm) return { ok: false, rowsAffected: 0, data: {}, error: `Room ${args.room_id} not found in event.` };
      }
      if (args.speaker_id) {
        const sp = db.prepare('SELECT id FROM speakers WHERE id = ? AND event_id = ?').get(args.speaker_id, eventId);
        if (!sp) return { ok: false, rowsAffected: 0, data: {}, error: `Speaker ${args.speaker_id} not found in event.` };
      }

      const info = db
        .prepare(
          `UPDATE sessions SET
            title = COALESCE(?, title),
            start_time = ?,
            end_time = ?,
            room_id = CASE WHEN ? THEN ? ELSE room_id END,
            speaker_id = CASE WHEN ? THEN ? ELSE speaker_id END,
            status = COALESCE(?, status)
           WHERE id = ? AND event_id = ?`
        )
        .run(
          args.title ?? null,
          nextStart,
          nextEnd,
          args.room_id !== undefined ? 1 : 0,
          args.room_id ?? null,
          args.speaker_id !== undefined ? 1 : 0,
          args.speaker_id ?? null,
          args.status ?? null,
          args.session_id,
          eventId
        );

      return {
        ok: true,
        rowsAffected: info.changes,
        data: { sessionId: args.session_id, start_time: nextStart, end_time: nextEnd },
      };
    },
  },

  check_schedule_conflicts: {
    name: 'check_schedule_conflicts',
    description: 'Run deterministic validation across sessions, workshops, speakers, rooms, and event bounds and return all detected conflicts.',
    requiresApproval: false,
    schema: EmptySchema,
    execute: (_args, db, eventId) => {
      const snap = loadEventSnapshotForValidation(db, eventId);
      if (!snap) return { ok: false, rowsAffected: 0, data: {}, error: 'Event not found.' };
      const report = runDeterministicValidation(snap);

      // Sync risk records & event validation status cleanly
      const now = new Date().toISOString();
      db.transaction(() => {
        db.prepare('DELETE FROM risks WHERE event_id = ?').run(eventId);
        const ins = db.prepare(
          `INSERT INTO risks (id, event_id, category, severity, description, explanation, affected_resource, recommended_action, responsible_agent, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Open', ?)`
        );
        for (const r of report.conflicts) {
          ins.run(uid('rsk'), eventId, r.category, r.severity, r.description, r.explanation, r.affected_resource, r.recommended_action, r.responsible_agent, now);
        }
        db.prepare(`UPDATE events SET validation_status = ?, updated_at = ? WHERE id = ?`).run(report.decision, now, eventId);
      })();

      return {
        ok: true,
        rowsAffected: report.conflicts.length,
        data: {
          decision: report.decision,
          summary: report.summary,
          conflicts: report.conflicts.map((c) => ({
            category: c.category,
            severity: c.severity,
            description: c.description,
            affected_resource: c.affected_resource,
            recommended_action: c.recommended_action,
          })),
        },
      };
    },
  },

  resolve_schedule_conflicts: {
    name: 'resolve_schedule_conflicts',
    description: 'Automatically resolve declined speakers, speaker double-bookings, room overlaps, and room capacity issues in SQLite.',
    requiresApproval: false,
    schema: EmptySchema,
    execute: (_args, db, eventId, agent) => {
      const snap = loadEventSnapshotForValidation(db, eventId);
      if (!snap) return { ok: false, rowsAffected: 0, data: {}, error: 'Event not found.' };

      const fixesApplied: string[] = [];
      const sortedRooms = [...snap.rooms].sort((a, b) => a.capacity - b.capacity);
      const availableSpeakers = snap.speakers.filter((s) => s.confirmation_status !== 'Declined');
      const fixedSessions = snap.sessions.map((s) => ({ ...s }));
      const fixedWorkshops = snap.workshops.map((w) => ({ ...w }));

      const findFreeRoom = (minCap: number, start: string, end: string, excludeId: string) =>
        sortedRooms.find((r) => {
          if (r.capacity < minCap) return false;
          const busy =
            fixedSessions.some(
              (s) => s.id !== excludeId && s.status !== 'Cancelled' && s.room_id === r.id && intervalsOverlap(s.start_time, s.end_time, start, end)
            ) ||
            fixedWorkshops.some((w) => w.id !== excludeId && w.room_id === r.id && intervalsOverlap(w.start_time, w.end_time, start, end));
          return !busy;
        });

      const findFreeSpeaker = (start: string, end: string, excludeId: string) =>
        availableSpeakers.find((sp) => {
          const busy =
            fixedSessions.some(
              (s) => s.id !== excludeId && s.status !== 'Cancelled' && s.speaker_id === sp.id && intervalsOverlap(s.start_time, s.end_time, start, end)
            ) ||
            fixedWorkshops.some(
              (w) => w.id !== excludeId && w.instructor_id === sp.id && intervalsOverlap(w.start_time, w.end_time, start, end)
            );
          return !busy;
        });

      let rowsChanged = 0;

      for (let i = 0; i < fixedSessions.length; i++) {
        const cur = fixedSessions[i];
        if (cur.status === 'Cancelled') continue;

        const curRoom = snap.rooms.find((r) => r.id === cur.room_id);
        const roomOverlap = fixedSessions.some(
          (other, idx) =>
            idx < i &&
            other.status !== 'Cancelled' &&
            other.room_id === cur.room_id &&
            intervalsOverlap(other.start_time, other.end_time, cur.start_time, cur.end_time)
        );
        if (!curRoom || roomOverlap || cur.expected_attendees > curRoom.capacity) {
          const altRoom = findFreeRoom(cur.expected_attendees, cur.start_time, cur.end_time, cur.id) ?? findFreeRoom(0, cur.start_time, cur.end_time, cur.id);
          if (altRoom && altRoom.id !== cur.room_id) {
            cur.room_id = altRoom.id;
            if (cur.expected_attendees > altRoom.capacity) cur.expected_attendees = altRoom.capacity;
            fixesApplied.push(`Reassigned "${cur.title}" to room ${altRoom.name}.`);
          }
        }

        if (cur.speaker_id) {
          const spk = snap.speakers.find((s) => s.id === cur.speaker_id);
          const spkOverlap = fixedSessions.some(
            (other, idx) =>
              idx < i &&
              other.status !== 'Cancelled' &&
              other.speaker_id === cur.speaker_id &&
              intervalsOverlap(other.start_time, other.end_time, cur.start_time, cur.end_time)
          );
          if (!spk || spk.confirmation_status === 'Declined' || spkOverlap) {
            const replacement = findFreeSpeaker(cur.start_time, cur.end_time, cur.id);
            if (replacement) {
              cur.speaker_id = replacement.id;
              fixesApplied.push(`Reassigned speaker for "${cur.title}" to ${replacement.name}.`);
            }
          }
        }
      }

      db.transaction(() => {
        for (const s of fixedSessions) {
          const upd = db
            .prepare(`UPDATE sessions SET speaker_id = ?, room_id = ?, expected_attendees = ? WHERE id = ? AND event_id = ?`)
            .run(s.speaker_id, s.room_id, s.expected_attendees, s.id, eventId);
          rowsChanged += upd.changes;
        }
        if (fixesApplied.length > 0) {
          db.prepare(
            `INSERT INTO revisions (id, event_id, revision_number, changed_section, previous_value_json, new_value_json, reason, responsible_agent, validation_status, created_at)
             VALUES (?, ?, (SELECT COALESCE(MAX(revision_number), 0) + 1 FROM revisions WHERE event_id = ?), 'Autonomous Schedule Fix', ?, ?, ?, ?, 'PENDING', ?)`
          ).run(
            uid('rev'),
            eventId,
            eventId,
            JSON.stringify({ summary: 'Pre-remediation schedule state' }),
            JSON.stringify({ fixesApplied }),
            fixesApplied.join(' '),
            agent,
            new Date().toISOString()
          );
        }
      })();

      const afterSnap = loadEventSnapshotForValidation(db, eventId)!;
      const afterReport = runDeterministicValidation(afterSnap);

      return {
        ok: true,
        rowsAffected: fixesApplied.length > 0 ? rowsChanged : 0,
        data: {
          fixesApplied,
          remainingCriticalConflicts: afterReport.summary.critical,
          validationDecision: afterReport.decision,
        },
      };
    },
  },

  delete_session: {
    name: 'delete_session',
    description: 'Delete a scheduled session permanently from the conference timetable (requires organizer approval).',
    requiresApproval: true,
    approvalCategory: 'delete',
    schema: DeleteSessionToolSchema,
    summarizeImpact: (args, db, eventId) => {
      const ses = db.prepare('SELECT title, start_time FROM sessions WHERE id = ? AND event_id = ?').get(args.session_id, eventId) as
        | { title: string; start_time: string }
        | undefined;
      return {
        impact: `Permanently delete session "${ses?.title ?? args.session_id}" (${ses?.start_time ?? 'scheduled slot'}). Reason: ${args.reason}`,
        risk: 'Deleting a session removes it from the published agenda and frees the assigned speaker and room.',
      };
    },
    execute: (args, db, eventId) => {
      const existing = db.prepare('SELECT id, title FROM sessions WHERE id = ? AND event_id = ?').get(args.session_id, eventId) as
        | { id: string; title: string }
        | undefined;
      if (!existing) {
        return { ok: false, rowsAffected: 0, data: {}, error: `Session ${args.session_id} not found.` };
      }
      const info = db.prepare('DELETE FROM sessions WHERE id = ? AND event_id = ?').run(args.session_id, eventId);
      return { ok: true, rowsAffected: info.changes, data: { deletedSessionId: existing.id, title: existing.title } };
    },
  },

  cancel_speaker: {
    name: 'cancel_speaker',
    description: 'Mark a speaker as Declined and identify all sessions impacted by the cancellation (requires organizer approval).',
    requiresApproval: true,
    approvalCategory: 'cancellation',
    schema: CancelSpeakerToolSchema,
    summarizeImpact: (args, db, eventId) => {
      const spk = db.prepare('SELECT name, role_type FROM speakers WHERE id = ? AND event_id = ?').get(args.speaker_id, eventId) as
        | { name: string; role_type: string }
        | undefined;
      const impacted = db
        .prepare(`SELECT id, title FROM sessions WHERE event_id = ? AND speaker_id = ? AND status != 'Cancelled'`)
        .all(eventId, args.speaker_id) as Array<{ id: string; title: string }>;
      return {
        impact: `Mark ${spk?.role_type ?? 'speaker'} "${spk?.name ?? args.speaker_id}" as Declined. Impacts ${impacted.length} scheduled session(s): ${impacted.map((i) => i.title).join(', ') || 'none'}.`,
        risk:
          impacted.length > 0
            ? 'Affected sessions will trigger a critical Speaker Conflict until replacement speakers or schedule adjustments are completed.'
            : 'No sessions currently assigned; roster count will drop by 1.',
      };
    },
    execute: (args, db, eventId) => {
      const spk = db.prepare('SELECT id, name FROM speakers WHERE id = ? AND event_id = ?').get(args.speaker_id, eventId) as
        | { id: string; name: string }
        | undefined;
      if (!spk) {
        return { ok: false, rowsAffected: 0, data: {}, error: `Speaker ${args.speaker_id} not found.` };
      }
      const info = db
        .prepare(`UPDATE speakers SET confirmation_status = 'Declined' WHERE id = ? AND event_id = ?`)
        .run(args.speaker_id, eventId);
      const impacted = db
        .prepare(`SELECT id, title FROM sessions WHERE event_id = ? AND speaker_id = ? AND status != 'Cancelled'`)
        .all(eventId, args.speaker_id) as Array<{ id: string; title: string }>;
      return {
        ok: true,
        rowsAffected: info.changes,
        data: { speakerId: spk.id, speakerName: spk.name, confirmation_status: 'Declined', impactedSessions: impacted },
      };
    },
  },

  calculate_event_budget: {
    name: 'calculate_event_budget',
    description: 'Compute deterministic conference budget totals, department allocations, actual expenses, remaining headroom, and budget warnings.',
    requiresApproval: false,
    schema: EmptySchema,
    execute: (_args, db, eventId) => {
      const ev = db.prepare('SELECT total_budget, currency FROM events WHERE id = ?').get(eventId) as
        | { total_budget: number; currency: string }
        | undefined;
      if (!ev) return { ok: false, rowsAffected: 0, data: {}, error: 'Event not found.' };
      const allocations = db.prepare('SELECT * FROM budget_allocations WHERE event_id = ?').all(eventId) as BudgetAllocation[];
      const expenses = db.prepare('SELECT * FROM expenses WHERE event_id = ? ORDER BY expense_date DESC').all(eventId) as Expense[];
      const summary = calculateBudgetSummary(ev.total_budget, allocations, expenses);
      const issues = validateBudgetAllocations(ev.total_budget, allocations);
      return {
        ok: true,
        rowsAffected: 0,
        data: {
          currency: ev.currency,
          summary,
          categoryBreakdown: allocations.map((a) => ({
            category: a.category,
            estimated: a.estimated_amount,
            actual: a.actual_amount,
          })),
          issuesCount: issues.length,
        },
      };
    },
  },

  update_expense: {
    name: 'update_expense',
    description: 'Record a real expense or update category actual spending in SQLite (requires organizer approval).',
    requiresApproval: true,
    approvalCategory: 'expense',
    schema: UpdateExpenseToolSchema,
    summarizeImpact: (args, db, eventId) => {
      const ev = db.prepare('SELECT total_budget, currency FROM events WHERE id = ?').get(eventId) as
        | { total_budget: number; currency: string }
        | undefined;
      const allocations = db.prepare('SELECT * FROM budget_allocations WHERE event_id = ?').all(eventId) as BudgetAllocation[];
      const expenses = db.prepare('SELECT * FROM expenses WHERE event_id = ?').all(eventId) as Expense[];
      const curSummary = ev ? calculateBudgetSummary(ev.total_budget, allocations, expenses) : null;
      const afterActual = (curSummary?.actualSpending ?? 0) + args.amount;
      return {
        impact: `Record ${ev?.currency ?? 'INR'} ${args.amount.toLocaleString()} expense under "${args.category}" (${args.description}).`,
        risk:
          ev && afterActual > ev.total_budget
            ? `Projected actual spend (${afterActual.toLocaleString()}) exceeds total conference budget (${ev.total_budget.toLocaleString()}).`
            : `Actual spend rises from ${(curSummary?.actualSpending ?? 0).toLocaleString()} to ${afterActual.toLocaleString()} within total budget.`,
      };
    },
    execute: (args, db, eventId) => {
      const ev = db.prepare('SELECT id FROM events WHERE id = ?').get(eventId);
      if (!ev) return { ok: false, rowsAffected: 0, data: {}, error: 'Event not found.' };
      const id = uid('exp');
      const expDate = args.expense_date ?? new Date().toISOString().slice(0, 10);

      let changes = 0;
      db.transaction(() => {
        const ins = db
          .prepare(`INSERT INTO expenses (id, event_id, category, amount, description, expense_date) VALUES (?, ?, ?, ?, ?, ?)`)
          .run(id, eventId, args.category, args.amount, args.description, expDate);
        changes += ins.changes;

        const existingAlloc = db
          .prepare('SELECT id FROM budget_allocations WHERE event_id = ? AND category = ?')
          .get(eventId, args.category) as { id: string } | undefined;

        if (existingAlloc) {
          const upd = db
            .prepare(
              `UPDATE budget_allocations SET
                actual_amount = actual_amount + ?,
                estimated_amount = COALESCE(?, estimated_amount)
               WHERE id = ? AND event_id = ?`
            )
            .run(args.amount, args.adjust_estimated_amount ?? null, existingAlloc.id, eventId);
          changes += upd.changes;
        } else {
          const insAlloc = db
            .prepare(
              `INSERT INTO budget_allocations (id, event_id, category, department, estimated_amount, actual_amount, description)
               VALUES (?, ?, ?, 'Operations', ?, ?, ?)`
            )
            .run(uid('bdg'), eventId, args.category, args.adjust_estimated_amount ?? args.amount, args.amount, args.description);
          changes += insAlloc.changes;
        }
      })();

      return {
        ok: true,
        rowsAffected: changes,
        data: { expenseId: id, category: args.category, amount: args.amount, expense_date: expDate },
      };
    },
  },

  manage_registration: {
    name: 'manage_registration',
    description: 'Register an attendee, toggle check-in, or adjust a registration tier capacity.',
    requiresApproval: false,
    schema: ManageRegistrationToolSchema,
    execute: (args, db, eventId) => {
      if (args.action === 'register_attendee') {
        if (!args.name || !args.email) {
          return { ok: false, rowsAffected: 0, data: {}, error: 'name and email are required to register an attendee.' };
        }
        reconcileEventRegistrationCategories(db, eventId);
        const cat = db
          .prepare('SELECT * FROM registration_categories WHERE event_id = ? AND category_name = ?')
          .get(eventId, args.category) as { id: string; capacity: number; registered_count: number } | undefined;
        const regStatus = cat && cat.registered_count >= cat.capacity ? 'Waitlisted' : 'Confirmed';
        const id = uid('att');
        const now = new Date().toISOString();
        let changes = 0;
        db.transaction(() => {
          changes += db
            .prepare(
              `INSERT INTO attendees (id, event_id, name, email, category, registration_status, check_in_status, ticket_type, is_demo, created_at)
               VALUES (?, ?, ?, ?, ?, ?, 'Not Checked In', ?, 0, ?)`
            )
            .run(id, eventId, args.name, args.email, args.category, regStatus, args.ticket_type, now).changes;
          if (cat && regStatus === 'Confirmed') {
            changes += db
              .prepare('UPDATE registration_categories SET registered_count = registered_count + 1 WHERE id = ?')
              .run(cat.id).changes;
          }
        })();
        return { ok: true, rowsAffected: changes, data: { attendeeId: id, name: args.name, registration_status: regStatus } };
      }

      if (args.action === 'check_in_attendee') {
        if (!args.attendee_id) {
          return { ok: false, rowsAffected: 0, data: {}, error: 'attendee_id is required to check in an attendee.' };
        }
        const info = db
          .prepare(`UPDATE attendees SET check_in_status = 'Checked In' WHERE id = ? AND event_id = ?`)
          .run(args.attendee_id, eventId);
        if (info.changes === 0) {
          return { ok: false, rowsAffected: 0, data: {}, error: `Attendee ${args.attendee_id} not found in event.` };
        }
        return { ok: true, rowsAffected: info.changes, data: { attendeeId: args.attendee_id, check_in_status: 'Checked In' } };
      }

      if (args.action === 'update_category_capacity') {
        if (!args.new_capacity) {
          return { ok: false, rowsAffected: 0, data: {}, error: 'new_capacity is required.' };
        }
        const info = db
          .prepare(`UPDATE registration_categories SET capacity = ? WHERE event_id = ? AND category_name = ?`)
          .run(args.new_capacity, eventId, args.category);
        if (info.changes === 0) {
          return { ok: false, rowsAffected: 0, data: {}, error: `Category ${args.category} not found.` };
        }
        return { ok: true, rowsAffected: info.changes, data: { category: args.category, capacity: args.new_capacity } };
      }

      return { ok: false, rowsAffected: 0, data: {}, error: 'Unsupported registration action.' };
    },
  },

  generate_event_report: {
    name: 'generate_event_report',
    description: 'Generate a live executive operational readiness report from SQLite tables.',
    requiresApproval: false,
    schema: EmptySchema,
    execute: (_args, db, eventId) => {
      const plan = getFullConferencePlan(db, eventId);
      if (!plan) return { ok: false, rowsAffected: 0, data: {}, error: 'Event not found.' };
      return {
        ok: true,
        rowsAffected: 0,
        data: {
          generatedAt: new Date().toISOString(),
          event: plan.event.name,
          status: plan.event.status,
          validationDecision: plan.validation.decision,
          criticalConflicts: plan.validation.summary.critical,
          warnings: plan.validation.summary.high + plan.validation.summary.medium,
          sessionsScheduled: plan.sessions.length,
          confirmedSpeakers: plan.speakers.filter((s) => s.confirmation_status === 'Confirmed').length,
          declinedSpeakers: plan.speakers.filter((s) => s.confirmation_status === 'Declined').length,
          openTasks: plan.tasks.filter((t) => t.status !== 'Completed').length,
          budgetUtilizationPercent: plan.budgetSummary.utilizationPercent,
          remainingBudget: plan.budgetSummary.remainingBudget,
          currency: plan.event.currency,
        },
      };
    },
  },

  create_task: {
    name: 'create_task',
    description: 'Create an actionable department task in SQLite with owner role, priority, and due date.',
    requiresApproval: false,
    schema: CreateTaskToolSchema,
    execute: (args, db, eventId) => {
      const ev = db.prepare('SELECT start_date FROM events WHERE id = ?').get(eventId) as { start_date: string } | undefined;
      if (!ev) return { ok: false, rowsAffected: 0, data: {}, error: 'Event not found.' };

      const id = uid('tsk');
      const dueDate = args.due_date ?? ev.start_date;
      const info = db
        .prepare(
          `INSERT INTO tasks (id, event_id, title, description, department, assigned_role, priority, status, due_date, dependencies_json, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'Not Started', ?, '[]', ?)`
        )
        .run(id, eventId, args.title, args.description, args.department, args.assigned_role, args.priority, dueDate, args.notes);

      return { ok: true, rowsAffected: info.changes, data: { taskId: id, title: args.title, priority: args.priority, due_date: dueDate } };
    },
  },

  update_task_status: {
    name: 'update_task_status',
    description: 'Update the status and optional operational notes on an existing conference task.',
    requiresApproval: false,
    schema: UpdateTaskStatusToolSchema,
    execute: (args, db, eventId) => {
      const info = db
        .prepare(
          `UPDATE tasks SET
            status = ?,
            notes = COALESCE(?, notes)
           WHERE id = ? AND event_id = ?`
        )
        .run(args.status, args.notes ?? null, args.task_id, eventId);
      if (info.changes === 0) {
        return { ok: false, rowsAffected: 0, data: {}, error: `Task ${args.task_id} not found for this conference.` };
      }
      return { ok: true, rowsAffected: info.changes, data: { taskId: args.task_id, status: args.status } };
    },
  },
};

export function listToolsMetadata() {
  return Object.values(BACKEND_TOOLS).map((t) => ({
    name: t.name,
    description: t.description,
    requiresApproval: t.requiresApproval,
    approvalCategory: t.approvalCategory ?? null,
  }));
}
