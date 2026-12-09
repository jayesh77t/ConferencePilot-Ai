import type Database from 'better-sqlite3';
import type {
  BudgetAllocation,
  ConferenceEvent,
  Expense,
  RegistrationCategory,
  Risk,
  Room,
  Session,
  Speaker,
  Track,
  ValidationDecision,
  ValidationReport,
  Workshop,
} from '../../src/shared/types.ts';
import { calculateBudgetSummary, validateBudgetAllocations } from './budgetService.ts';
import { reconcileEventRegistrationCategories } from './registrationService.ts';

function parseIsoMs(value: string): number {
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? NaN : ms;
}

export function intervalsOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  const s1 = parseIsoMs(aStart);
  const e1 = parseIsoMs(aEnd);
  const s2 = parseIsoMs(bStart);
  const e2 = parseIsoMs(bEnd);
  if (Number.isNaN(s1) || Number.isNaN(e1) || Number.isNaN(s2) || Number.isNaN(e2)) {
    return false;
  }
  return s1 < e2 && s2 < e1;
}

export function getMinutesBetween(start: string, end: string): number {
  const s = parseIsoMs(start);
  const e = parseIsoMs(end);
  if (Number.isNaN(s) || Number.isNaN(e)) return 0;
  return Math.round((e - s) / 60000);
}

export interface DeterministicValidationInput {
  event: ConferenceEvent;
  tracks: Track[];
  speakers: Speaker[];
  rooms: Room[];
  sessions: Session[];
  workshops: Workshop[];
  registrationCategories: RegistrationCategory[];
  budgetAllocations: BudgetAllocation[];
  expenses?: Expense[];
}

export function runDeterministicValidation(input: DeterministicValidationInput): ValidationReport {
  const { event, tracks, speakers, rooms, sessions, workshops, registrationCategories, budgetAllocations, expenses = [] } = input;
  const conflicts: Risk[] = [];
  const now = new Date().toISOString();
  let riskCounter = 1;

  const pushRisk = (
    category: Risk['category'],
    severity: Risk['severity'],
    description: string,
    explanation: string,
    affected_resource: string,
    recommended_action: string,
    responsible_agent: Risk['responsible_agent'] = 'workhorse'
  ) => {
    conflicts.push({
      id: `val_${event.id}_${riskCounter++}`,
      event_id: event.id,
      category,
      severity,
      description,
      explanation,
      affected_resource,
      recommended_action,
      responsible_agent,
      status: 'Open',
      created_at: now,
    });
  };

  // Rule 1: Date validation
  if (event.end_date < event.start_date) {
    pushRisk(
      'Operational',
      'Critical',
      'Conference end date is earlier than start date.',
      `Start date ${event.start_date} is after end date ${event.end_date}.`,
      event.id,
      'Adjust conference end date to be on or after start date.',
      'mastermind'
    );
  }

  const eventStartDay = event.start_date;
  const eventEndDay = event.end_date;

  const speakerMap = new Map(speakers.map((s) => [s.id, s]));
  const roomMap = new Map(rooms.map((r) => [r.id, r]));
  const trackMap = new Map(tracks.map((t) => [t.id, t]));

  // Rule 2, 3, 10: Session timing & bounds
  const activeSessions = sessions.filter((s) => s.status !== 'Cancelled');
  for (const s of activeSessions) {
    const durationMin = getMinutesBetween(s.start_time, s.end_time);
    if (durationMin <= 0) {
      pushRisk(
        'Track',
        'Critical',
        `Session "${s.title}" has invalid start/end times.`,
        `Start (${s.start_time}) must precede end (${s.end_time}).`,
        s.id,
        'Set a valid positive session duration.',
        'workhorse'
      );
    }
    const dayStr = s.start_time.slice(0, 10);
    if (dayStr < eventStartDay || dayStr > eventEndDay) {
      pushRisk(
        'Track',
        'Critical',
        `Session "${s.title}" falls outside conference dates (${eventStartDay} to ${eventEndDay}).`,
        `Scheduled on ${dayStr}.`,
        s.id,
        'Move session within the approved conference date range.',
        'workhorse'
      );
    }
    if (s.track_id && !trackMap.has(s.track_id)) {
      pushRisk(
        'Track',
        'High',
        `Session "${s.title}" references missing track (${s.track_id}).`,
        'Track integrity check failed.',
        s.id,
        'Assign session to an existing active track.',
        'workhorse'
      );
    }
    if (s.room_id) {
      const room = roomMap.get(s.room_id);
      if (!room) {
        pushRisk(
          'Room',
          'Critical',
          `Session "${s.title}" references non-existent room (${s.room_id}).`,
          'Room lookup failed.',
          s.id,
          'Allocate session to a configured room.',
          'workhorse'
        );
      } else if (s.expected_attendees > room.capacity) {
        pushRisk(
          'Room',
          'Critical',
          `Room capacity exceeded for "${s.title}" in ${room.name}.`,
          `Expected attendance (${s.expected_attendees}) exceeds ${room.name} capacity (${room.capacity}).`,
          s.id,
          `Move session to a larger room or cap expected attendance at ${room.capacity}.`,
          'workhorse'
        );
      }
    } else if (s.session_type !== 'Break' && s.session_type !== 'Networking') {
      pushRisk(
        'Room',
        'High',
        `Session "${s.title}" has no assigned room.`,
        'Every keynote, talk, and panel requires a room assignment.',
        s.id,
        'Assign an available room with sufficient capacity.',
        'workhorse'
      );
    }

    if (s.speaker_id) {
      const spk = speakerMap.get(s.speaker_id);
      if (!spk) {
        pushRisk(
          'Speaker',
          'Critical',
          `Session "${s.title}" references missing speaker (${s.speaker_id}).`,
          'Speaker ID not found in event roster.',
          s.id,
          'Assign a valid speaker or mark slot open.',
          'workhorse'
        );
      } else {
        if (spk.confirmation_status === 'Declined') {
          pushRisk(
            'Speaker',
            'Critical',
            `Declined speaker ${spk.name} is still assigned to "${s.title}".`,
            'Speaker declined invitation.',
            s.id,
            'Reassign session to an alternate confirmed or invited speaker.',
            'workhorse'
          );
        }
        if ((s.session_type === 'Opening Keynote' || s.session_type === 'Closing Keynote') && spk.confirmation_status !== 'Confirmed') {
          pushRisk(
            'Speaker',
            'Medium',
            `Keynote "${s.title}" speaker ${spk.name} is ${spk.confirmation_status} (not yet Confirmed).`,
            'Keynote sessions require confirmed speaker commitment.',
            spk.id,
            'Confirm keynote speaker availability or prepare backup keynote.',
            'mastermind'
          );
        }
      }
    }
  }

  // Combine sessions + workshops for speaker/instructor & room overlap detection
  type TimelineItem = {
    id: string;
    kind: 'session' | 'workshop';
    title: string;
    speakerId: string | null;
    roomId: string | null;
    start: string;
    end: string;
  };

  const timelineItems: TimelineItem[] = [
    ...activeSessions.map((s) => ({
      id: s.id,
      kind: 'session' as const,
      title: s.title,
      speakerId: s.speaker_id,
      roomId: s.room_id,
      start: s.start_time,
      end: s.end_time,
    })),
    ...workshops.map((w) => ({
      id: w.id,
      kind: 'workshop' as const,
      title: w.title,
      speakerId: w.instructor_id,
      roomId: w.room_id,
      start: w.start_time,
      end: w.end_time,
    })),
  ];

  // Workshop-specific checks
  for (const w of workshops) {
    const durationMin = getMinutesBetween(w.start_time, w.end_time);
    if (durationMin <= 0) {
      pushRisk(
        'Track',
        'Critical',
        `Workshop "${w.title}" has invalid timing.`,
        `Start (${w.start_time}) must precede end (${w.end_time}).`,
        w.id,
        'Adjust workshop start and end times.',
        'workhorse'
      );
    }
    const dayStr = w.start_time.slice(0, 10);
    if (dayStr < eventStartDay || dayStr > eventEndDay) {
      pushRisk(
        'Track',
        'Critical',
        `Workshop "${w.title}" falls outside conference dates.`,
        `Scheduled on ${dayStr}.`,
        w.id,
        'Reschedule workshop inside conference dates.',
        'workhorse'
      );
    }
    if (w.room_id) {
      const room = roomMap.get(w.room_id);
      if (room && w.capacity > room.capacity) {
        pushRisk(
          'Room',
          'Critical',
          `Workshop "${w.title}" capacity (${w.capacity}) exceeds room ${room.name} (${room.capacity}).`,
          'Room seating limit violated.',
          w.id,
          `Lower workshop capacity to ${room.capacity} or move to a larger lab.`,
          'workhorse'
        );
      }
    }
    if (w.instructor_id && speakerMap.get(w.instructor_id)?.confirmation_status === 'Declined') {
      pushRisk(
        'Speaker',
        'Critical',
        `Workshop "${w.title}" instructor has declined.`,
        'Declined instructor cannot lead workshop.',
        w.id,
        'Assign a replacement workshop instructor.',
        'workhorse'
      );
    }
  }

  // Pairwise speaker & room overlaps
  for (let i = 0; i < timelineItems.length; i++) {
    for (let j = i + 1; j < timelineItems.length; j++) {
      const a = timelineItems[i];
      const b = timelineItems[j];
      if (!intervalsOverlap(a.start, a.end, b.start, b.end)) {
        continue;
      }
      if (a.speakerId && b.speakerId && a.speakerId === b.speakerId) {
        const spkName = speakerMap.get(a.speakerId)?.name ?? a.speakerId;
        pushRisk(
          'Speaker',
          'Critical',
          `Double-booked speaker: ${spkName} scheduled simultaneously for "${a.title}" and "${b.title}".`,
          `Overlap detected between ${a.start}–${a.end} and ${b.start}–${b.end}.`,
          b.id,
          `Move "${b.title}" to a non-overlapping slot or assign a different speaker.`,
          'workhorse'
        );
      }
      if (a.roomId && b.roomId && a.roomId === b.roomId) {
        const roomName = roomMap.get(a.roomId)?.name ?? a.roomId;
        pushRisk(
          'Room',
          'Critical',
          `Room conflict in ${roomName}: "${a.title}" overlaps with "${b.title}".`,
          `Exclusive room double-booked during ${a.start}–${a.end}.`,
          b.id,
          `Reassign "${b.title}" to an available room or different time slot.`,
          'workhorse'
        );
      }
    }
  }

  // Rule 11 & 12: Registration & Capacity
  const maxAllowedCap = Math.max(event.venue_capacity, event.configuration_json?.maxRegistrationCapacity ?? event.venue_capacity);
  const totalRegCap = registrationCategories.reduce((sum, rc) => sum + Math.max(0, rc.capacity), 0);
  const totalRegistered = registrationCategories.reduce((sum, rc) => sum + Math.max(0, rc.registered_count), 0);
  const bottlenecks: string[] = [];

  if (event.expected_attendees < 0) {
    pushRisk('Capacity', 'Critical', 'Expected attendees cannot be negative.', 'Invalid attendee count.', event.id, 'Set positive expected attendees.', 'mastermind');
  }
  if (event.expected_attendees > event.venue_capacity && event.format !== 'Virtual') {
    bottlenecks.push(`Expected attendees (${event.expected_attendees}) exceed venue capacity (${event.venue_capacity})`);
    pushRisk(
      'Capacity',
      'Critical',
      `Expected attendance (${event.expected_attendees}) exceeds physical venue capacity (${event.venue_capacity}).`,
      'Fire safety and seating capacity constraint violated.',
      event.id,
      'Increase venue capacity, shift overflow to virtual stream, or reduce registration cap.',
      'workhorse'
    );
  }
  if (totalRegCap > maxAllowedCap) {
    bottlenecks.push(`Registration tier sum (${totalRegCap}) exceeds approved limit (${maxAllowedCap})`);
    pushRisk(
      'Capacity',
      'High',
      `Combined registration category capacity (${totalRegCap}) exceeds maximum limit (${maxAllowedCap}).`,
      'Registration tiers exceed configured threshold.',
      'registration_categories',
      'Scale down registration category limits proportionally.',
      'workhorse'
    );
  }

  // Rule 13 & 14: Budget Validation
  const budgetSummary = calculateBudgetSummary(event.total_budget, budgetAllocations, expenses);
  const budgetIssues = validateBudgetAllocations(event.total_budget, budgetAllocations);
  for (const bi of budgetIssues) {
    pushRisk('Budget', bi.severity, bi.description, 'Deterministic budget arithmetic check.', bi.affectedResource, bi.recommendedAction, 'workhorse');
  }

  // Rule 17: Hybrid / Virtual requirements
  if (event.format === 'Hybrid' || event.format === 'Virtual') {
    const hasVirtualCapableRoom = rooms.some(
      (r) =>
        r.room_type === 'Virtual Stage' ||
        r.equipment_json.some((eq) => /livestream|video conferencing|broadcast/i.test(eq))
    );
    if (!hasVirtualCapableRoom) {
      pushRisk(
        'Operational',
        'High',
        `${event.format} event has no virtual stage or livestream-equipped room configured.`,
        'Hybrid/Virtual attendees require broadcast equipment.',
        'rooms',
        'Add a Virtual Stage or equip the main auditorium with livestream encoders.',
        'workhorse'
      );
    }
  }

  const summary = {
    critical: conflicts.filter((c) => c.severity === 'Critical').length,
    high: conflicts.filter((c) => c.severity === 'High').length,
    medium: conflicts.filter((c) => c.severity === 'Medium').length,
    low: conflicts.filter((c) => c.severity === 'Low').length,
    total: conflicts.length,
  };

  let decision: ValidationDecision = 'APPROVED';
  if (summary.critical > 0) {
    decision = 'REJECTED_NEEDS_REVISION';
  } else if (summary.high > 0 || summary.medium > 0) {
    decision = 'APPROVED_WITH_WARNINGS';
  }

  return {
    decision,
    conflicts,
    summary,
    budgetSummary,
    capacitySummary: {
      venueCapacity: event.venue_capacity,
      expectedAttendees: event.expected_attendees,
      totalRegistrationCapacity: totalRegCap,
      registeredCount: totalRegistered,
      bottlenecks,
    },
  };
}

export function loadEventSnapshotForValidation(db: Database.Database, eventId: string): DeterministicValidationInput | null {
  const row = db.prepare('SELECT * FROM events WHERE id = ?').get(eventId) as Record<string, unknown> | undefined;
  if (!row) return null;

  const event: ConferenceEvent = {
    id: String(row.id),
    name: String(row.name),
    organization: String(row.organization),
    description: String(row.description),
    category: String(row.category),
    format: row.format as ConferenceEvent['format'],
    start_date: String(row.start_date),
    end_date: String(row.end_date),
    timezone: String(row.timezone),
    duration: Number(row.duration),
    expected_attendees: Number(row.expected_attendees),
    total_budget: Number(row.total_budget),
    currency: (row.currency as ConferenceEvent['currency']) || 'INR',
    venue_name: String(row.venue_name),
    venue_capacity: Number(row.venue_capacity),
    configuration_json: JSON.parse(String(row.configuration_json)),
    status: row.status as ConferenceEvent['status'],
    validation_status: row.validation_status as ValidationDecision,
    is_demo: Boolean(row.is_demo),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };

  const tracks = db.prepare('SELECT * FROM tracks WHERE event_id = ?').all(eventId) as Track[];
  const speakers = (db.prepare('SELECT * FROM speakers WHERE event_id = ?').all(eventId) as Array<Record<string, unknown>>).map((s) => ({
    ...s,
    expertise_json: JSON.parse(String(s.expertise_json || '[]')),
    availability_json: JSON.parse(String(s.availability_json || '{}')),
  })) as Speaker[];

  const rooms = (db.prepare('SELECT * FROM rooms WHERE event_id = ?').all(eventId) as Array<Record<string, unknown>>).map((r) => ({
    ...r,
    equipment_json: JSON.parse(String(r.equipment_json || '[]')),
    accessibility_json: JSON.parse(String(r.accessibility_json || '[]')),
    availability_json: JSON.parse(String(r.availability_json || '{}')),
  })) as Room[];

  const sessions = db.prepare('SELECT * FROM sessions WHERE event_id = ?').all(eventId) as Session[];
  const workshops = db.prepare('SELECT * FROM workshops WHERE event_id = ?').all(eventId) as Workshop[];
  const registrationCategories = reconcileEventRegistrationCategories(db, eventId);
  const budgetAllocations = db.prepare('SELECT * FROM budget_allocations WHERE event_id = ?').all(eventId) as BudgetAllocation[];
  const expenses = db.prepare('SELECT * FROM expenses WHERE event_id = ?').all(eventId) as Expense[];

  return {
    event,
    tracks,
    speakers,
    rooms,
    sessions,
    workshops,
    registrationCategories,
    budgetAllocations,
    expenses,
  };
}
