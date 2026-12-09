import crypto from 'crypto';
import type Database from 'better-sqlite3';
import type { Response } from 'express';
import type {
  AgentMessage,
  AgentType,
  BudgetAllocation,
  ConferenceEvent,
  Room,
  Session,
  Speaker,
  Track,
  ValidationDecision,
  Workshop,
} from '../../src/shared/types.ts';
import { runDevilsAdvocateAgent } from '../agents/devilsAdvocate.agent.ts';
import { runMastermindAgent } from '../agents/mastermind.agent.ts';
import { runWorkhorseAgent } from '../agents/workhorse.agent.ts';
import { getProviderStatus, type ProviderMode } from '../services/aiProvider.ts';
import {
  DEMO_CATEGORY_BASELINE,
  getConfirmedAttendeeCountsByCategory,
  REGISTRATION_CATEGORY_ORDER,
} from '../services/registrationService.ts';
import {
  intervalsOverlap,
  loadEventSnapshotForValidation,
  runDeterministicValidation,
} from '../services/validationService.ts';

const sseSubscribers = new Map<string, Set<Response>>();

export function subscribeEventStream(eventId: string, res: Response): void {
  if (!sseSubscribers.has(eventId)) {
    sseSubscribers.set(eventId, new Set());
  }
  sseSubscribers.get(eventId)!.add(res);
}

export function unsubscribeEventStream(eventId: string, res: Response): void {
  sseSubscribers.get(eventId)?.delete(res);
}

export function broadcastSse(eventId: string, eventName: string, payload: unknown): void {
  const clients = sseSubscribers.get(eventId);
  if (!clients) return;
  const serialized = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of clients) {
    res.write(serialized);
  }
}

function uid(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
}

function addMinutesIso(dateStr: string, timeHHMM: string, durationMin: number): { start: string; end: string } {
  const [hh, mm] = timeHHMM.split(':').map((n) => parseInt(n, 10) || 0);
  const startTotalMin = hh * 60 + mm;
  const endTotalMin = startTotalMin + durationMin;
  const pad = (v: number) => String(v).padStart(2, '0');
  const start = `${dateStr}T${pad(Math.floor(startTotalMin / 60))}:${pad(startTotalMin % 60)}:00`;
  const end = `${dateStr}T${pad(Math.floor(endTotalMin / 60))}:${pad(endTotalMin % 60)}:00`;
  return { start, end };
}

function addDaysToDate(dateStr: string, offset: number): string {
  const dt = new Date(`${dateStr}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + offset);
  return dt.toISOString().slice(0, 10);
}

function subtractDaysFromDate(dateStr: string, days: number): string {
  const dt = new Date(`${dateStr}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() - days);
  return dt.toISOString().slice(0, 10);
}

function logAgentMessage(
  db: Database.Database,
  eventId: string,
  sender: AgentMessage['sender_agent'],
  receiver: AgentMessage['receiver_agent'],
  messageType: AgentMessage['message_type'],
  payload: AgentMessage['message_json']
): AgentMessage {
  const msg: AgentMessage = {
    id: uid('msg'),
    event_id: eventId,
    sender_agent: sender,
    receiver_agent: receiver,
    message_type: messageType,
    message_json: payload,
    created_at: new Date().toISOString(),
  };

  db.prepare(
    `INSERT INTO agent_messages (id, event_id, sender_agent, receiver_agent, message_type, message_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(msg.id, eventId, sender, receiver, messageType, JSON.stringify(payload), msg.created_at);

  broadcastSse(eventId, 'agent_message', msg);
  return msg;
}

function updateAgentStatus(
  db: Database.Database,
  eventId: string,
  agentType: AgentType,
  status: 'Idle' | 'Running' | 'Completed' | 'Error',
  currentTask: string
): string {
  const existing = db
    .prepare('SELECT id FROM agents WHERE event_id = ? AND agent_type = ?')
    .get(eventId, agentType) as { id: string } | undefined;
  const now = new Date().toISOString();

  if (existing) {
    db.prepare(
      `UPDATE agents SET status = ?, current_task = ?, started_at = COALESCE(started_at, ?), completed_at = ? WHERE id = ?`
    ).run(status, currentTask, now, status === 'Completed' ? now : null, existing.id);
    broadcastSse(eventId, 'agent_status', { id: existing.id, agent_type: agentType, status, current_task: currentTask });
    return existing.id;
  }

  const id = uid('agt');
  db.prepare(
    `INSERT INTO agents (id, event_id, agent_type, status, current_task, started_at, completed_at) VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, eventId, agentType, status, currentTask, now, status === 'Completed' ? now : null);
  broadcastSse(eventId, 'agent_status', { id, agent_type: agentType, status, current_task: currentTask });
  return id;
}

function recordAgentRun(
  db: Database.Database,
  eventId: string,
  agentId: string,
  runNumber: number,
  input: unknown,
  output: unknown,
  status: 'Completed' | 'Failed',
  errorMessage: string | null = null
): void {
  db.prepare(
    `INSERT INTO agent_runs (id, event_id, agent_id, run_number, input_json, output_json, status, error_message, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    uid('run'),
    eventId,
    agentId,
    runNumber,
    JSON.stringify(input),
    JSON.stringify(output),
    status,
    errorMessage,
    new Date().toISOString()
  );
}

function resolveConflictsDeterministically(
  event: ConferenceEvent,
  sessions: Session[],
  workshops: Workshop[],
  rooms: Room[],
  speakers: Speaker[]
): { fixedSessions: Session[]; fixedWorkshops: Workshop[]; fixesApplied: string[] } {
  const fixesApplied: string[] = [];
  const sortedRooms = [...rooms].sort((a, b) => a.capacity - b.capacity);
  const availableSpeakers = speakers.filter((s) => s.confirmation_status !== 'Declined');
  const fixedSessions = sessions.map((s) => ({ ...s }));
  const fixedWorkshops = workshops.map((w) => ({ ...w }));

  const findFreeRoom = (minCap: number, start: string, end: string, excludeId: string): Room | undefined => {
    return sortedRooms.find((r) => {
      if (r.capacity < minCap) return false;
      const roomBusy =
        fixedSessions.some((s) => s.id !== excludeId && s.status !== 'Cancelled' && s.room_id === r.id && intervalsOverlap(s.start_time, s.end_time, start, end)) ||
        fixedWorkshops.some((w) => w.id !== excludeId && w.room_id === r.id && intervalsOverlap(w.start_time, w.end_time, start, end));
      return !roomBusy;
    });
  };

  const findFreeSpeaker = (start: string, end: string, excludeId: string): Speaker | undefined => {
    return availableSpeakers.find((sp) => {
      const busy =
        fixedSessions.some((s) => s.id !== excludeId && s.status !== 'Cancelled' && s.speaker_id === sp.id && intervalsOverlap(s.start_time, s.end_time, start, end)) ||
        fixedWorkshops.some((w) => w.id !== excludeId && w.instructor_id === sp.id && intervalsOverlap(w.start_time, w.end_time, start, end));
      return !busy;
    });
  };

  // Fix sessions
  for (let i = 0; i < fixedSessions.length; i++) {
    const cur = fixedSessions[i];
    if (cur.status === 'Cancelled') continue;

    const assignedRoom = rooms.find((r) => r.id === cur.room_id);
    const roomOverlapping = fixedSessions.some(
      (other, idx) => idx < i && other.status !== 'Cancelled' && other.room_id === cur.room_id && intervalsOverlap(other.start_time, other.end_time, cur.start_time, cur.end_time)
    );
    const capacityExceeded = assignedRoom ? cur.expected_attendees > assignedRoom.capacity : true;

    if (!assignedRoom || roomOverlapping || capacityExceeded) {
      const betterRoom = findFreeRoom(cur.expected_attendees, cur.start_time, cur.end_time, cur.id) ?? findFreeRoom(0, cur.start_time, cur.end_time, cur.id);
      if (betterRoom) {
        cur.room_id = betterRoom.id;
        if (cur.expected_attendees > betterRoom.capacity) {
          cur.expected_attendees = betterRoom.capacity;
        }
        fixesApplied.push(`Reallocated "${cur.title}" to ${betterRoom.name} (cap ${betterRoom.capacity}).`);
      } else {
        // Shift time by 60 minutes until free inside event window
        const dayStr = cur.start_time.slice(0, 10);
        const startHr = Math.min(17, parseInt(cur.start_time.slice(11, 13), 10) + 1);
        const shifted = addMinutesIso(dayStr, `${String(startHr).padStart(2, '0')}:00`, 45);
        cur.start_time = shifted.start;
        cur.end_time = shifted.end;
        fixesApplied.push(`Rescheduled "${cur.title}" to ${shifted.start.slice(11, 16)} to clear room overlap.`);
      }
    }

    if (cur.speaker_id) {
      const spk = speakers.find((s) => s.id === cur.speaker_id);
      const spkOverlap = fixedSessions.some(
        (other, idx) => idx < i && other.status !== 'Cancelled' && other.speaker_id === cur.speaker_id && intervalsOverlap(other.start_time, other.end_time, cur.start_time, cur.end_time)
      );
      if (!spk || spk.confirmation_status === 'Declined' || spkOverlap) {
        const replacement = findFreeSpeaker(cur.start_time, cur.end_time, cur.id);
        if (replacement) {
          cur.speaker_id = replacement.id;
          fixesApplied.push(`Assigned ${replacement.name} to "${cur.title}" to resolve speaker conflict.`);
        } else {
          const dayStr = cur.start_time.slice(0, 10);
          const nextDay = addDaysToDate(event.start_date, Math.max(0, event.duration - 1));
          const targetDay = dayStr < nextDay ? nextDay : event.start_date;
          const shifted = addMinutesIso(targetDay, '16:15', 45);
          cur.start_time = shifted.start;
          cur.end_time = shifted.end;
          fixesApplied.push(`Moved "${cur.title}" to ${targetDay} 16:15 to clear speaker double-booking.`);
        }
      }
    }
  }

  // Fix workshops
  for (let i = 0; i < fixedWorkshops.length; i++) {
    const w = fixedWorkshops[i];
    const wRoom = rooms.find((r) => r.id === w.room_id);
    const roomConflict =
      fixedSessions.some((s) => s.status !== 'Cancelled' && s.room_id === w.room_id && intervalsOverlap(s.start_time, s.end_time, w.start_time, w.end_time)) ||
      fixedWorkshops.some((other, idx) => idx < i && other.room_id === w.room_id && intervalsOverlap(other.start_time, other.end_time, w.start_time, w.end_time));

    if (!wRoom || roomConflict || w.capacity > wRoom.capacity) {
      const freeLab = findFreeRoom(w.capacity, w.start_time, w.end_time, w.id) ?? findFreeRoom(10, w.start_time, w.end_time, w.id);
      if (freeLab) {
        w.room_id = freeLab.id;
        if (w.capacity > freeLab.capacity) w.capacity = freeLab.capacity;
        fixesApplied.push(`Reallocated workshop "${w.title}" to ${freeLab.name}.`);
      }
    }

    if (w.instructor_id) {
      const instr = speakers.find((s) => s.id === w.instructor_id);
      const instrBusy =
        fixedSessions.some((s) => s.status !== 'Cancelled' && s.speaker_id === w.instructor_id && intervalsOverlap(s.start_time, s.end_time, w.start_time, w.end_time)) ||
        fixedWorkshops.some((other, idx) => idx < i && other.instructor_id === w.instructor_id && intervalsOverlap(other.start_time, other.end_time, w.start_time, w.end_time));
      if (!instr || instr.confirmation_status === 'Declined' || instrBusy) {
        const alt = findFreeSpeaker(w.start_time, w.end_time, w.id);
        if (alt) {
          w.instructor_id = alt.id;
          fixesApplied.push(`Assigned ${alt.name} as instructor for workshop "${w.title}".`);
        }
      }
    }
  }

  return { fixedSessions, fixedWorkshops, fixesApplied };
}

export interface OrchestrationResult {
  decision: ValidationDecision;
  cyclesRun: number;
  providerUsed: ProviderMode;
}

export async function runMultiAgentPlanning(
  db: Database.Database,
  eventId: string,
  options?: { mode?: ProviderMode; injectDemoConflict?: boolean }
): Promise<OrchestrationResult> {
  const snapshot = loadEventSnapshotForValidation(db, eventId);
  if (!snapshot) {
    throw new Error(`Event ${eventId} not found`);
  }

  const event = snapshot.event;
  const providerStatus = getProviderStatus();
  const mode = options?.mode ?? providerStatus.activeMode;

  db.prepare(`UPDATE events SET status = 'Planning', updated_at = ? WHERE id = ?`).run(new Date().toISOString(), eventId);

  // Clear previous auto-generated planning artifacts while preserving manually imported confirmed speakers if present
  const mastermindId = updateAgentStatus(db, eventId, 'mastermind', 'Running', 'Analyzing conference requirements and designing track strategy');
  const workhorseId = updateAgentStatus(db, eventId, 'workhorse', 'Idle', 'Awaiting Mastermind strategic blueprint');
  const devilsId = updateAgentStatus(db, eventId, 'devils_advocate', 'Idle', 'Standby for independent schedule & budget audit');

  // STEP 1: MASTERMIND
  const mmResult = await runMastermindAgent(event, mode);
  recordAgentRun(db, eventId, mastermindId, 1, { eventId, mode }, mmResult.output, 'Completed');
  updateAgentStatus(db, eventId, 'mastermind', 'Completed', 'Strategy, tracks, and department task tree finalized');

  // Persist tracks & tasks
  const tracks: Track[] = [];
  const perTrackAttendees = Math.max(40, Math.round(event.expected_attendees / Math.max(1, mmResult.output.suggestedTracks.length)));

  db.transaction(() => {
    db.prepare('DELETE FROM sessions WHERE event_id = ?').run(eventId);
    db.prepare('DELETE FROM workshops WHERE event_id = ?').run(eventId);
    db.prepare('DELETE FROM tracks WHERE event_id = ?').run(eventId);
    db.prepare('DELETE FROM tasks WHERE event_id = ?').run(eventId);
    db.prepare('DELETE FROM risks WHERE event_id = ?').run(eventId);

    const insertTrack = db.prepare(
      `INSERT INTO tracks (id, event_id, name, description, category, coordinator, status, expected_attendees) VALUES (?, ?, ?, ?, ?, ?, 'Active', ?)`
    );
    for (const st of mmResult.output.suggestedTracks) {
      const trk: Track = {
        id: uid('trk'),
        event_id: eventId,
        name: st.name,
        description: st.description,
        category: st.category,
        coordinator: st.coordinator,
        status: 'Active',
        expected_attendees: perTrackAttendees,
      };
      tracks.push(trk);
      insertTrack.run(trk.id, eventId, trk.name, trk.description, trk.category, trk.coordinator, trk.expected_attendees);
    }

    const insertTask = db.prepare(
      `INSERT INTO tasks (id, event_id, title, description, department, assigned_role, priority, status, due_date, dependencies_json, notes) VALUES (?, ?, ?, ?, ?, ?, ?, 'Not Started', ?, '[]', '')`
    );
    for (const tk of mmResult.output.planningTasks) {
      const due = subtractDaysFromDate(event.start_date, tk.dueDaysBeforeEvent);
      insertTask.run(uid('tsk'), eventId, tk.title, tk.description, tk.department, tk.assignedRole, tk.priority, due);
    }
  })();

  logAgentMessage(db, eventId, 'mastermind', 'workhorse', 'DELEGATION', {
    summary: `Defined ${tracks.length} conference tracks and ${mmResult.output.planningTasks.length} departmental tasks.`,
    details: mmResult.output.workhorseDirectives,
    cycle: 1,
    executionMode: mmResult.providerUsed,
  });

  // Ensure rooms exist based on event configuration if none present
  let rooms = snapshot.rooms;
  if (rooms.length === 0) {
    const generatedRooms: Room[] = [];
    const rs = event.configuration_json.roomSummary;
    const eq = rs.equipment.length > 0 ? rs.equipment : ['Projector', 'Microphone', 'Sound System', 'Internet'];
    const acc = rs.accessibility.length > 0 ? rs.accessibility : ['Step-free access'];

    const audCount = Math.max(1, rs.auditoriums);
    for (let i = 0; i < audCount; i++) {
      generatedRooms.push({
        id: uid('rm'),
        event_id: eventId,
        name: i === 0 ? 'Main Auditorium' : `Auditorium ${i + 1}`,
        room_type: 'Auditorium',
        capacity: event.venue_capacity,
        equipment_json: [...eq, ...(event.format !== 'In-person' ? ['Hybrid Livestream'] : [])],
        accessibility_json: acc,
        availability_json: { start_time: '08:00', end_time: '19:00', available_days: [event.start_date, event.end_date] },
      });
    }
    const confCount = Math.max(tracks.length, rs.conferenceRooms);
    const hallCap = Math.max(120, Math.ceil(event.expected_attendees / Math.max(1, tracks.length)) + 40);
    for (let i = 0; i < confCount; i++) {
      generatedRooms.push({
        id: uid('rm'),
        event_id: eventId,
        name: `Conference Hall ${String.fromCharCode(65 + i)}`,
        room_type: 'Conference Room',
        capacity: hallCap,
        equipment_json: eq,
        accessibility_json: acc,
        availability_json: { start_time: '08:00', end_time: '19:00', available_days: [event.start_date, event.end_date] },
      });
    }
    const labCount = Math.max(1, rs.workshopRooms);
    for (let i = 0; i < labCount; i++) {
      generatedRooms.push({
        id: uid('rm'),
        event_id: eventId,
        name: `Workshop Lab ${i + 1}`,
        room_type: 'Workshop Room',
        capacity: 75,
        equipment_json: [...eq, 'Whiteboard'],
        accessibility_json: acc,
        availability_json: { start_time: '08:00', end_time: '19:00', available_days: [event.start_date, event.end_date] },
      });
    }
    if (event.format === 'Hybrid' || event.format === 'Virtual') {
      generatedRooms.push({
        id: uid('rm'),
        event_id: eventId,
        name: 'Virtual Broadcast Stage',
        room_type: 'Virtual Stage',
        capacity: event.expected_attendees,
        equipment_json: ['Video Conferencing', 'Recording Equipment', 'Internet'],
        accessibility_json: ['Live captions'],
        availability_json: { start_time: '08:00', end_time: '19:00', available_days: [event.start_date, event.end_date] },
      });
    }

    const insertRoom = db.prepare(
      `INSERT INTO rooms (id, event_id, name, room_type, capacity, equipment_json, accessibility_json, availability_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    db.transaction(() => {
      for (const r of generatedRooms) {
        insertRoom.run(
          r.id,
          eventId,
          r.name,
          r.room_type,
          r.capacity,
          JSON.stringify(r.equipment_json),
          JSON.stringify(r.accessibility_json),
          JSON.stringify(r.availability_json)
        );
      }
    })();
    rooms = generatedRooms;
  }

  // Ensure speaker placeholder slots exist (never auto-marked Confirmed!)
  let speakers = snapshot.speakers;
  if (speakers.length === 0) {
    const targetCount = Math.max(4, Math.min(40, event.configuration_json.speakerCounts.total));
    const generatedSpeakers: Speaker[] = [];
    for (let i = 0; i < targetCount; i++) {
      const role: Speaker['role_type'] =
        i < event.configuration_json.speakerCounts.keynote
          ? 'Keynote'
          : i < event.configuration_json.speakerCounts.keynote + event.configuration_json.speakerCounts.workshopInstructor
          ? 'Workshop Instructor'
          : 'Guest';
      generatedSpeakers.push({
        id: uid('spk'),
        event_id: eventId,
        name: `Planned ${role} Slot #${i + 1}`,
        designation: `${role} Candidate`,
        organization: 'To Be Confirmed',
        biography: `Reserved speaker slot for ${tracks[i % tracks.length]?.name ?? event.category}.`,
        email: `speaker-slot-${i + 1}@pending.local`,
        role_type: role,
        expertise_json: [tracks[i % tracks.length]?.name ?? event.category],
        availability_json: { days: [event.start_date, event.end_date], start_time: '08:00', end_time: '19:00' },
        preferred_duration: event.configuration_json.defaultSessionDuration || 45,
        travel_requirements: 'Pending speaker onboarding',
        accommodation_requirements: 'Pending speaker onboarding',
        confirmation_status: 'Invited', // Rule: never auto-mark confirmed
      });
    }
    const insertSpk = db.prepare(
      `INSERT INTO speakers (id, event_id, name, designation, organization, biography, email, role_type, expertise_json, availability_json, preferred_duration, travel_requirements, accommodation_requirements, confirmation_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Invited')`
    );
    db.transaction(() => {
      for (const s of generatedSpeakers) {
        insertSpk.run(
          s.id,
          eventId,
          s.name,
          s.designation,
          s.organization,
          s.biography,
          s.email,
          s.role_type,
          JSON.stringify(s.expertise_json),
          JSON.stringify(s.availability_json),
          s.preferred_duration,
          s.travel_requirements,
          s.accommodation_requirements
        );
      }
    })();
    speakers = generatedSpeakers;
  }

  // STEP 2: WORKHORSE (Parallelizable prep + Session/Budget/Registration synthesis)
  updateAgentStatus(db, eventId, 'workhorse', 'Running', 'Scheduling parallel tracks, rooms, workshops, and deterministic budget');
  const whResult = await runWorkhorseAgent(event, tracks, speakers, rooms, mmResult.output.workhorseDirectives, mode);
  recordAgentRun(db, eventId, workhorseId, 1, { tracks: tracks.length }, whResult.output, 'Completed');

  const auditorium = rooms.find((r) => r.room_type === 'Auditorium') ?? rooms[0];
  const confRooms = rooms.filter((r) => r.room_type === 'Conference Room' || r.room_type === 'Auditorium');
  const labRooms = rooms.filter((r) => r.room_type === 'Workshop Room');

  // Build initial sessions deterministically mapped from Workhorse blueprints
  const sessions: Session[] = whResult.output.sessionBlueprints.map((bp, idx) => {
    const dayDate = addDaysToDate(event.start_date, Math.min(Math.max(0, event.duration - 1), bp.dayOffset));
    const { start, end } = addMinutesIso(dayDate, bp.startHour, bp.durationMinutes);
    const trk = tracks[bp.trackIndex % tracks.length];
    const isPlenary = bp.sessionType === 'Opening Keynote' || bp.sessionType === 'Closing Keynote' || bp.sessionType === 'Registration' || bp.sessionType === 'Meal' || bp.sessionType === 'Break';
    const room = isPlenary ? auditorium : confRooms[bp.trackIndex % confRooms.length] ?? auditorium;
    const needsSpeaker = bp.sessionType !== 'Registration' && bp.sessionType !== 'Meal' && bp.sessionType !== 'Break';
    const spk = needsSpeaker ? speakers[idx % speakers.length] : null;
    const expected = Math.min(room.capacity, Math.max(30, Math.round(event.expected_attendees * bp.expectedRatio)));

    return {
      id: uid('ses'),
      event_id: eventId,
      track_id: isPlenary && bp.sessionType !== 'Opening Keynote' && bp.sessionType !== 'Closing Keynote' ? null : trk?.id ?? null,
      speaker_id: spk?.id ?? null,
      room_id: room.id,
      title: bp.title,
      description: bp.description,
      session_type: bp.sessionType,
      start_time: start,
      end_time: end,
      expected_attendees: expected,
      status: 'Scheduled',
    };
  });

  // Intentionally demonstrate real conflict resolution when requested (or if LLM blueprint produced an overlap)
  if (options?.injectDemoConflict && sessions.length >= 3 && speakers.length >= 1) {
    sessions[2].speaker_id = sessions[1].speaker_id;
    sessions[2].start_time = sessions[1].start_time;
    sessions[2].end_time = sessions[1].end_time;
    sessions[2].room_id = sessions[1].room_id;
  }

  // Build initial workshops
  const workshopCount = Math.min(Math.max(1, labRooms.length * 2), 6);
  const workshops: Workshop[] = [];
  for (let i = 0; i < workshopCount; i++) {
    const dayOffset = i % Math.max(1, event.duration);
    const dayDate = addDaysToDate(event.start_date, dayOffset);
    const hour = i < 2 ? '11:30' : '14:30';
    const { start, end } = addMinutesIso(dayDate, hour, 90);
    const lab = labRooms[i % labRooms.length] ?? confRooms[i % confRooms.length] ?? auditorium;
    const instr = speakers.find((s) => s.role_type === 'Workshop Instructor') ?? speakers[speakers.length - 1 - (i % speakers.length)];
    const trk = tracks[i % tracks.length];
    workshops.push({
      id: uid('wsh'),
      event_id: eventId,
      title: `${trk?.name ?? event.category} Hands-On Lab ${i + 1}`,
      description: `Interactive 90-minute technical workshop covering practical implementation patterns.`,
      topic: trk?.name ?? event.category,
      instructor_id: instr?.id ?? null,
      room_id: lab?.id ?? null,
      track_id: trk?.id ?? null,
      start_time: start,
      end_time: end,
      capacity: Math.min(65, lab?.capacity ?? 60),
      registered_count: 0,
      required_materials: 'Laptop & workshop guide',
      prerequisites: 'Basic domain familiarity',
    });
  }

  // Deterministic budget calculation from Workhorse percentages (sum capped <= total_budget)
  const rawPercSum = whResult.output.budgetBlueprints.reduce((sum, b) => sum + b.percentage, 0) || 100;
  const scale = rawPercSum > 100 ? 100 / rawPercSum : 1;
  const allocations: BudgetAllocation[] = whResult.output.budgetBlueprints.map((b) => ({
    id: uid('bdg'),
    event_id: eventId,
    category: b.category,
    department: b.department,
    estimated_amount: Math.floor((event.total_budget * (b.percentage * scale)) / 100),
    actual_amount: 0,
    description: b.description,
  }));

  // Persist initial Workhorse draft + registration categories (preserving all 7 tiers & attendee counts)
  const persistScheduleAndBudget = (curSessions: Session[], curWorkshops: Workshop[]) => {
    const existingRegRows = db
      .prepare('SELECT category_name, capacity, registered_count, waitlist_limit FROM registration_categories WHERE event_id = ?')
      .all(eventId) as Array<{
      category_name: string;
      capacity: number;
      registered_count: number;
      waitlist_limit: number;
    }>;
    const existingRegMap = new Map(existingRegRows.map((r) => [r.category_name, r]));
    const confirmedMap = getConfirmedAttendeeCountsByCategory(db, eventId, false);
    const liveConfirmedMap = getConfirmedAttendeeCountsByCategory(db, eventId, true);

    db.transaction(() => {
      db.prepare('DELETE FROM sessions WHERE event_id = ?').run(eventId);
      db.prepare('DELETE FROM workshops WHERE event_id = ?').run(eventId);
      db.prepare('DELETE FROM budget_allocations WHERE event_id = ?').run(eventId);
      db.prepare('DELETE FROM registration_categories WHERE event_id = ?').run(eventId);

      const insSes = db.prepare(
        `INSERT INTO sessions (id, event_id, track_id, speaker_id, room_id, title, description, session_type, start_time, end_time, expected_attendees, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const s of curSessions) {
        insSes.run(s.id, eventId, s.track_id, s.speaker_id, s.room_id, s.title, s.description, s.session_type, s.start_time, s.end_time, s.expected_attendees, s.status);
      }

      const insWsh = db.prepare(
        `INSERT INTO workshops (id, event_id, title, description, topic, instructor_id, room_id, track_id, start_time, end_time, capacity, registered_count, required_materials, prerequisites)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const w of curWorkshops) {
        insWsh.run(w.id, eventId, w.title, w.description, w.topic, w.instructor_id, w.room_id, w.track_id, w.start_time, w.end_time, w.capacity, w.registered_count, w.required_materials, w.prerequisites);
      }

      const insBdg = db.prepare(
        `INSERT INTO budget_allocations (id, event_id, category, department, estimated_amount, actual_amount, description) VALUES (?, ?, ?, ?, ?, ?, ?)`
      );
      for (const a of allocations) {
        insBdg.run(a.id, eventId, a.category, a.department, a.estimated_amount, a.actual_amount, a.description);
      }

      const ab = event.configuration_json.attendeeBreakdown;
      const defaultSponsorCap = Math.max(10, Math.round(event.venue_capacity * 0.04));
      const defaultMediaCap = Math.max(5, Math.round(event.venue_capacity * 0.02));
      const rawCaps: Record<string, number> = {
        General: existingRegMap.get('General')?.capacity ?? ab.general,
        VIP: existingRegMap.get('VIP')?.capacity ?? ab.vip,
        Student: existingRegMap.get('Student')?.capacity ?? ab.student,
        Speaker: existingRegMap.get('Speaker')?.capacity ?? ab.speaker,
        Sponsor:
          existingRegMap.get('Sponsor')?.capacity ??
          (event.is_demo ? DEMO_CATEGORY_BASELINE.Sponsor.capacity : defaultSponsorCap),
        Media:
          existingRegMap.get('Media')?.capacity ??
          (event.is_demo ? DEMO_CATEGORY_BASELINE.Media.capacity : defaultMediaCap),
        Staff: existingRegMap.get('Staff')?.capacity ?? ab.staff,
      };
      if (event.is_demo) {
        for (const catName of REGISTRATION_CATEGORY_ORDER) {
          rawCaps[catName] = existingRegMap.get(catName)?.capacity ?? DEMO_CATEGORY_BASELINE[catName].capacity;
        }
      }

      const maxAllowedCap = Math.min(
        event.venue_capacity,
        event.configuration_json.maxRegistrationCapacity || event.venue_capacity
      );
      const capSum = REGISTRATION_CATEGORY_ORDER.reduce((sum, name) => sum + (rawCaps[name] ?? 0), 0);
      const capRatio = capSum > maxAllowedCap && capSum > 0 ? maxAllowedCap / capSum : 1;

      const insReg = db.prepare(
        `INSERT INTO registration_categories (id, event_id, category_name, capacity, registered_count, waitlist_limit) VALUES (?, ?, ?, ?, ?, ?)`
      );
      for (const catName of REGISTRATION_CATEGORY_ORDER) {
        const prev = existingRegMap.get(catName);
        const demoBase = event.is_demo ? DEMO_CATEGORY_BASELINE[catName] : undefined;
        const cap = Math.max(1, Math.floor((rawCaps[catName] ?? 20) * capRatio));
        const confirmedRows = confirmedMap[catName] ?? 0;
        const liveRows = liveConfirmedMap[catName] ?? 0;
        const preservedCount = prev ? prev.registered_count : 0;
        const baselineDemoCount = demoBase ? demoBase.registered_count + liveRows : 0;
        const registeredCount = Math.max(preservedCount, baselineDemoCount, confirmedRows);
        const waitlistLimit = prev?.waitlist_limit ?? demoBase?.waitlist_limit ?? 25;

        insReg.run(uid('reg'), eventId, catName, cap, registeredCount, waitlistLimit);
      }
    })();
  };

  persistScheduleAndBudget(sessions, workshops);
  updateAgentStatus(db, eventId, 'workhorse', 'Completed', `Generated ${sessions.length} sessions, ${workshops.length} workshops, and budget`);

  logAgentMessage(db, eventId, 'workhorse', 'devils_advocate', 'EXECUTION', {
    summary: `Scheduled ${sessions.length} sessions across ${tracks.length} tracks and ${rooms.length} rooms.`,
    details: `${whResult.output.cateringNote} ${whResult.output.technicalNote}`,
    cycle: 1,
    executionMode: whResult.providerUsed,
  });

  // STEP 3: DEVIL'S ADVOCATE + BOUNDED 3-CYCLE CORRECTION LOOP
  let currentSessions = sessions;
  let currentWorkshops = workshops;
  let finalDecision: ValidationDecision = 'PENDING';
  let cyclesRun = 0;

  for (let cycle = 1; cycle <= 3; cycle++) {
    cyclesRun = cycle;
    updateAgentStatus(db, eventId, 'devils_advocate', 'Running', `Cycle ${cycle}: Auditing speaker overlaps, room capacity, and budget`);

    const freshSnap = loadEventSnapshotForValidation(db, eventId)!;
    const report = runDeterministicValidation(freshSnap);
    const daResult = await runDevilsAdvocateAgent(report, event.format, event.expected_attendees, mode);
    recordAgentRun(db, eventId, devilsId, cycle, { cycle, conflicts: report.summary }, { decision: report.decision, ...daResult.output }, 'Completed');

    finalDecision = report.decision;

    if (report.decision === 'REJECTED_NEEDS_REVISION' && cycle < 3) {
      logAgentMessage(db, eventId, 'devils_advocate', 'workhorse', 'AUDIT_REJECT', {
        summary: `Rejected Cycle ${cycle}: Found ${report.summary.critical} critical conflict(s).`,
        details: report.conflicts.slice(0, 3).map((c) => c.description).join(' | '),
        cycle,
        affectedIds: report.conflicts.map((c) => c.affected_resource),
        executionMode: daResult.providerUsed,
      });

      updateAgentStatus(db, eventId, 'workhorse', 'Running', `Cycle ${cycle + 1}: Resolving rejected scheduling & capacity issues`);
      const resolved = resolveConflictsDeterministically(event, currentSessions, currentWorkshops, rooms, speakers);
      currentSessions = resolved.fixedSessions;
      currentWorkshops = resolved.fixedWorkshops;
      persistScheduleAndBudget(currentSessions, currentWorkshops);

      db.prepare(
        `INSERT INTO revisions (id, event_id, revision_number, changed_section, previous_value_json, new_value_json, reason, responsible_agent, validation_status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'workhorse', 'PENDING', ?)`
      ).run(
        uid('rev'),
        eventId,
        cycle,
        'Automated Conflict Correction',
        JSON.stringify({ criticalConflicts: report.summary.critical }),
        JSON.stringify({ fixesApplied: resolved.fixesApplied }),
        resolved.fixesApplied.join(' ') || 'Resolved scheduling and capacity conflicts.',
        new Date().toISOString()
      );

      logAgentMessage(db, eventId, 'workhorse', 'devils_advocate', 'CORRECTION', {
        summary: `Applied ${resolved.fixesApplied.length} deterministic fix(es) for Cycle ${cycle + 1}.`,
        details: resolved.fixesApplied.slice(0, 3).join(' '),
        cycle: cycle + 1,
        executionMode: mode,
      });
      updateAgentStatus(db, eventId, 'workhorse', 'Completed', 'Corrections submitted for revalidation');
    } else {
      // Save final risks into DB
      db.transaction(() => {
        db.prepare('DELETE FROM risks WHERE event_id = ?').run(eventId);
        const insRisk = db.prepare(
          `INSERT INTO risks (id, event_id, category, severity, description, explanation, affected_resource, recommended_action, responsible_agent, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Open', ?)`
        );
        for (const r of report.conflicts) {
          insRisk.run(uid('rsk'), eventId, r.category, r.severity, r.description, r.explanation, r.affected_resource, r.recommended_action, r.responsible_agent, r.created_at);
        }
        for (const op of daResult.output.operationalRisks) {
          insRisk.run(
            uid('rsk'),
            eventId,
            op.category,
            op.severity,
            op.description,
            daResult.output.auditorSummary,
            eventId,
            op.recommendedAction,
            'devils_advocate',
            new Date().toISOString()
          );
        }
      })();

      logAgentMessage(db, eventId, 'devils_advocate', 'orchestrator', report.decision === 'REJECTED_NEEDS_REVISION' ? 'AUDIT_REJECT' : 'AUDIT_PASS', {
        summary: daResult.output.auditorSummary,
        details: `Final Status: ${report.decision} (${report.summary.critical} critical, ${report.summary.high + report.summary.medium} warnings).`,
        cycle,
        executionMode: daResult.providerUsed,
      });
      break;
    }
  }

  updateAgentStatus(db, eventId, 'devils_advocate', 'Completed', `Audit finished: ${finalDecision}`);
  const eventStatus = finalDecision === 'REJECTED_NEEDS_REVISION' ? 'Needs Revision' : 'Approved';
  db.prepare(`UPDATE events SET status = ?, validation_status = ?, updated_at = ? WHERE id = ?`).run(
    eventStatus,
    finalDecision,
    new Date().toISOString(),
    eventId
  );

  broadcastSse(eventId, 'plan_complete', { eventId, decision: finalDecision, cyclesRun });

  return {
    decision: finalDecision,
    cyclesRun,
    providerUsed: mode,
  };
}

export interface ReplanRequest {
  type:
    | 'speaker_unavailable'
    | 'room_unavailable'
    | 'increase_attendees'
    | 'reduce_budget'
    | 'add_track'
    | 'custom';
  targetId?: string;
  newValue?: number | string;
  reason: string;
}

export interface ReplanComparisonResult {
  revisionId: string;
  changedSection: string;
  previousValue: Record<string, unknown>;
  newValue: Record<string, unknown>;
  affectedSessions: string[];
  newRisksCount: number;
  validationStatus: ValidationDecision;
  fixesApplied: string[];
}

export async function runDynamicReplan(
  db: Database.Database,
  eventId: string,
  req: ReplanRequest
): Promise<ReplanComparisonResult> {
  const beforeSnap = loadEventSnapshotForValidation(db, eventId);
  if (!beforeSnap) throw new Error('Event not found');

  const event = beforeSnap.event;
  let previousValue: Record<string, unknown> = {};
  let newValue: Record<string, unknown> = {};
  let changedSection = 'Conference Plan';
  const affectedSessions: string[] = [];

  logAgentMessage(db, eventId, 'mastermind', 'workhorse', 'DELEGATION', {
    summary: `Dynamic Replan requested: ${req.reason}`,
    details: `Analyzing impact of ${req.type} across schedules, rooms, and budgets.`,
    cycle: 1,
    executionMode: getProviderStatus().activeMode,
  });

  if (req.type === 'speaker_unavailable') {
    changedSection = 'Speaker & Keynote Schedule';
    const targetSpeaker =
      (req.targetId ? beforeSnap.speakers.find((s) => s.id === req.targetId) : null) ??
      beforeSnap.speakers.find((s) => s.role_type === 'Keynote') ??
      beforeSnap.speakers[0];

    if (targetSpeaker) {
      previousValue = { speaker: targetSpeaker.name, status: targetSpeaker.confirmation_status };
      db.prepare(`UPDATE speakers SET confirmation_status = 'Declined' WHERE id = ?`).run(targetSpeaker.id);
      const impacted = beforeSnap.sessions.filter((s) => s.speaker_id === targetSpeaker.id);
      impacted.forEach((s) => affectedSessions.push(s.title));
      newValue = { speaker: targetSpeaker.name, status: 'Declined', affectedSessionCount: impacted.length };
    }
  } else if (req.type === 'room_unavailable') {
    changedSection = 'Room & Venue Allocation';
    const targetRoom =
      (req.targetId ? beforeSnap.rooms.find((r) => r.id === req.targetId) : null) ??
      beforeSnap.rooms.find((r) => r.room_type === 'Conference Room') ??
      beforeSnap.rooms[0];

    if (targetRoom) {
      previousValue = { room: targetRoom.name, capacity: targetRoom.capacity };
      const reducedCap = Math.max(20, Math.floor(targetRoom.capacity * 0.25));
      db.prepare(`UPDATE rooms SET capacity = ? WHERE id = ?`).run(reducedCap, targetRoom.id);
      const impacted = beforeSnap.sessions.filter((s) => s.room_id === targetRoom.id);
      impacted.forEach((s) => affectedSessions.push(s.title));
      newValue = { room: targetRoom.name, capacity: reducedCap, affectedSessionCount: impacted.length };
    }
  } else if (req.type === 'increase_attendees') {
    changedSection = 'Attendee & Venue Capacity';
    const targetCount = Number(req.newValue) || Math.round(event.expected_attendees * 1.5);
    previousValue = { expected_attendees: event.expected_attendees, venue_capacity: event.venue_capacity };
    const nextVenueCap = Math.max(event.venue_capacity, targetCount);
    db.prepare(`UPDATE events SET expected_attendees = ?, venue_capacity = ?, updated_at = ? WHERE id = ?`).run(
      targetCount,
      nextVenueCap,
      new Date().toISOString(),
      eventId
    );
    newValue = { expected_attendees: targetCount, venue_capacity: nextVenueCap };
  } else if (req.type === 'reduce_budget') {
    changedSection = 'Budget Allocations';
    const nextBudget = Number(req.newValue) || Math.round(event.total_budget * 0.8);
    previousValue = { total_budget: event.total_budget };
    const ratio = event.total_budget > 0 ? nextBudget / event.total_budget : 1;
    db.transaction(() => {
      db.prepare(`UPDATE events SET total_budget = ?, updated_at = ? WHERE id = ?`).run(nextBudget, new Date().toISOString(), eventId);
      for (const b of beforeSnap.budgetAllocations) {
        db.prepare(`UPDATE budget_allocations SET estimated_amount = ? WHERE id = ?`).run(Math.floor(b.estimated_amount * ratio), b.id);
      }
    })();
    newValue = { total_budget: nextBudget, scaledByPercent: Math.round(ratio * 100) };
  } else if (req.type === 'add_track') {
    changedSection = 'Session Tracks';
    const trackName = typeof req.newValue === 'string' && req.newValue.trim() ? req.newValue.trim() : 'Emerging AI Governance';
    previousValue = { trackCount: beforeSnap.tracks.length };
    const newTrkId = uid('trk');
    db.prepare(
      `INSERT INTO tracks (id, event_id, name, description, category, coordinator, status, expected_attendees) VALUES (?, ?, ?, ?, ?, 'Track Coordinator', 'Active', 150)`
    ).run(newTrkId, eventId, trackName, `Added via dynamic replanning: ${req.reason}`, event.category);
    newValue = { trackCount: beforeSnap.tracks.length + 1, addedTrack: trackName };
  } else {
    changedSection = 'Custom Operational Change';
    previousValue = { notes: event.configuration_json.additionalInstructions };
    newValue = { replanDirective: req.reason };
  }

  // Workhorse automatically resolves newly introduced conflicts
  const midSnap = loadEventSnapshotForValidation(db, eventId)!;
  const preReport = runDeterministicValidation(midSnap);
  let fixesApplied: string[] = [];

  if (preReport.summary.critical > 0) {
    logAgentMessage(db, eventId, 'devils_advocate', 'workhorse', 'AUDIT_REJECT', {
      summary: `Disruption triggered ${preReport.summary.critical} critical conflict(s). Routing to Workhorse.`,
      details: preReport.conflicts.slice(0, 3).map((c) => c.description).join(' | '),
      cycle: 1,
      executionMode: getProviderStatus().activeMode,
    });

    const resolved = resolveConflictsDeterministically(
      midSnap.event,
      midSnap.sessions,
      midSnap.workshops,
      midSnap.rooms,
      midSnap.speakers
    );
    fixesApplied = resolved.fixesApplied;

    db.transaction(() => {
      for (const s of resolved.fixedSessions) {
        db.prepare(`UPDATE sessions SET speaker_id = ?, room_id = ?, start_time = ?, end_time = ?, expected_attendees = ? WHERE id = ?`).run(
          s.speaker_id,
          s.room_id,
          s.start_time,
          s.end_time,
          s.expected_attendees,
          s.id
        );
      }
      for (const w of resolved.fixedWorkshops) {
        db.prepare(`UPDATE workshops SET instructor_id = ?, room_id = ?, capacity = ? WHERE id = ?`).run(
          w.instructor_id,
          w.room_id,
          w.capacity,
          w.id
        );
      }
    })();

    logAgentMessage(db, eventId, 'workhorse', 'devils_advocate', 'CORRECTION', {
      summary: `Workhorse resolved disruption with ${fixesApplied.length} schedule update(s).`,
      details: fixesApplied.join(' '),
      cycle: 1,
      executionMode: getProviderStatus().activeMode,
    });
  }

  // Revalidate after fixes
  const finalSnap = loadEventSnapshotForValidation(db, eventId)!;
  const finalReport = runDeterministicValidation(finalSnap);

  db.transaction(() => {
    db.prepare('DELETE FROM risks WHERE event_id = ?').run(eventId);
    const insRisk = db.prepare(
      `INSERT INTO risks (id, event_id, category, severity, description, explanation, affected_resource, recommended_action, responsible_agent, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Open', ?)`
    );
    for (const r of finalReport.conflicts) {
      insRisk.run(uid('rsk'), eventId, r.category, r.severity, r.description, r.explanation, r.affected_resource, r.recommended_action, r.responsible_agent, r.created_at);
    }
    db.prepare(`UPDATE events SET validation_status = ?, status = ?, updated_at = ? WHERE id = ?`).run(
      finalReport.decision,
      finalReport.decision === 'REJECTED_NEEDS_REVISION' ? 'Needs Revision' : 'Approved',
      new Date().toISOString(),
      eventId
    );
  })();

  logAgentMessage(db, eventId, 'devils_advocate', 'orchestrator', finalReport.decision === 'REJECTED_NEEDS_REVISION' ? 'AUDIT_REJECT' : 'AUDIT_PASS', {
    summary: `Revalidation after replanning: ${finalReport.decision}.`,
    details: `${finalReport.summary.critical} critical, ${finalReport.summary.high + finalReport.summary.medium} advisory items.`,
    cycle: 2,
    executionMode: getProviderStatus().activeMode,
  });

  const revCount = (db.prepare('SELECT COUNT(*) as c FROM revisions WHERE event_id = ?').get(eventId) as { c: number }).c;
  const revisionId = uid('rev');
  db.prepare(
    `INSERT INTO revisions (id, event_id, revision_number, changed_section, previous_value_json, new_value_json, reason, responsible_agent, validation_status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'workhorse', ?, ?)`
  ).run(
    revisionId,
    eventId,
    revCount + 1,
    changedSection,
    JSON.stringify(previousValue),
    JSON.stringify({ ...newValue, fixesApplied }),
    req.reason,
    finalReport.decision,
    new Date().toISOString()
  );

  return {
    revisionId,
    changedSection,
    previousValue,
    newValue,
    affectedSessions,
    newRisksCount: finalReport.summary.total,
    validationStatus: finalReport.decision,
    fixesApplied,
  };
}
