import Database from 'better-sqlite3';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../server/app.ts';
import { DEMO_EVENT_ID, seedDemoConference } from '../server/db/demoSeed.ts';
import { runMigrations } from '../server/db/migrations.ts';
import { runMultiAgentPlanning } from '../server/orchestration/agentOrchestrator.ts';
import { calculateBudgetSummary, validateBudgetAllocations } from '../server/services/budgetService.ts';
import {
  intervalsOverlap,
  loadEventSnapshotForValidation,
  runDeterministicValidation,
} from '../server/services/validationService.ts';
import { CreateEventSchema } from '../src/shared/types.ts';

function setupTestDb() {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  runMigrations(db);
  seedDemoConference(db);
  return db;
}

describe('Deterministic Validators & Budget Engine', () => {
  it('detects overlapping intervals accurately and ignores adjacent slots', () => {
    expect(intervalsOverlap('2027-03-18T10:00:00', '2027-03-18T11:00:00', '2027-03-18T10:30:00', '2027-03-18T11:30:00')).toBe(true);
    expect(intervalsOverlap('2027-03-18T10:00:00', '2027-03-18T11:00:00', '2027-03-18T11:00:00', '2027-03-18T12:00:00')).toBe(false);
  });

  it('validates demo conference seed has zero hard conflicts across 40 sessions, 30 speakers, 8 rooms, 6 workshops', () => {
    const db = setupTestDb();
    const snap = loadEventSnapshotForValidation(db, DEMO_EVENT_ID)!;
    expect(snap.sessions.length).toBe(40);
    expect(snap.speakers.length).toBe(30);
    expect(snap.rooms.length).toBe(8);
    expect(snap.workshops.length).toBe(6);

    const report = runDeterministicValidation(snap);
    expect(report.summary.critical).toBe(0);
    expect(report.decision).not.toBe('REJECTED_NEEDS_REVISION');
  });

  it('detects speaker double-booking and room double-booking', () => {
    const db = setupTestDb();
    const snap = loadEventSnapshotForValidation(db, DEMO_EVENT_ID)!;
    // Inject speaker & room overlap on two sessions
    snap.sessions[5].speaker_id = snap.sessions[4].speaker_id;
    snap.sessions[5].room_id = snap.sessions[4].room_id;

    const report = runDeterministicValidation(snap);
    expect(report.decision).toBe('REJECTED_NEEDS_REVISION');
    expect(report.conflicts.some((c) => c.category === 'Speaker' && c.severity === 'Critical')).toBe(true);
    expect(report.conflicts.some((c) => c.category === 'Room' && c.severity === 'Critical')).toBe(true);
  });

  it('enforces deterministic budget limits and blocks overspending or negative values', () => {
    const summary = calculateBudgetSummary(1500000, [
      { id: '1', event_id: 'e1', category: 'Venue', department: 'Venue', estimated_amount: 1000000, actual_amount: 200000, description: '' },
      { id: '2', event_id: 'e1', category: 'Contingency Reserve', department: 'Finance', estimated_amount: 600000, actual_amount: 0, description: '' },
    ]);
    expect(summary.overBudget).toBe(true);
    expect(summary.remainingBudget).toBe(-100000);

    const issues = validateBudgetAllocations(1500000, [
      { id: '1', event_id: 'e1', category: 'Venue', department: 'Venue', estimated_amount: -500, actual_amount: 0, description: '' },
    ]);
    expect(issues.some((i) => i.severity === 'Critical')).toBe(true);
  });

  it('validates CreateEventSchema via Zod', () => {
    const bad = CreateEventSchema.safeParse({ name: 'X' });
    expect(bad.success).toBe(false);
  });
});

describe('API Integration, Multi-Agent Correction Loop & Replanning', () => {
  let db: Database.Database;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    db = setupTestDb();
    app = createApp(db);
  });

  it('returns preloaded Global Technology & AI Summit 2027 demo conference', async () => {
    const res = await request(app).get(`/api/events/${DEMO_EVENT_ID}/plan`);
    expect(res.status).toBe(200);
    expect(res.body.event.name).toBe('Global Technology & AI Summit 2027');
    expect(res.body.sessions.length).toBe(40);
    expect(res.body.budgetSummary.totalBudget).toBe(1500000);
  });

  it('creates a new 2-day conference, injects conflict, runs Devil Advocate rejection + Workhorse fix, and approves', async () => {
    const createRes = await request(app).post('/api/events').send({
      name: 'E2E Verification Summit',
      organization: 'Syntax Squad',
      description: 'Two-day conference verification run.',
      category: 'Technology',
      format: 'Hybrid',
      start_date: '2027-06-10',
      end_date: '2027-06-11',
      timezone: 'Asia/Kolkata',
      expected_attendees: 1000,
      total_budget: 1500000,
      currency: 'INR',
      venue_name: 'Tech Convention Hall',
      venue_capacity: 1100,
      configuration_json: {
        maxRegistrationCapacity: 1100,
        attendeeBreakdown: { vip: 100, general: 700, student: 120, speaker: 30, staff: 50 },
        registrationType: 'Mixed',
        speakerCounts: { total: 16, keynote: 2, guest: 8, panelist: 4, workshopInstructor: 2 },
        defaultSessionDuration: 45,
        trackNames: ['AI', 'Cloud', 'Security', 'Data'],
        roomSummary: {
          conferenceRooms: 4,
          auditoriums: 1,
          workshopRooms: 2,
          mainStage: true,
          breakoutRooms: 1,
          networkingArea: true,
          diningArea: true,
          accessibility: ['Step-free access'],
          equipment: ['Projector', 'Hybrid Livestream'],
          internetMbps: 5000,
        },
        budgetOverrides: {},
        additionalInstructions: 'Generate 4 tracks with keynotes and labs.',
      },
    });

    expect(createRes.status).toBe(201);
    const eventId = createRes.body.event.id;

    // Run orchestrator with deliberate conflict injection in Cycle 1
    const result = await runMultiAgentPlanning(db, eventId, { mode: 'demo', injectDemoConflict: true });
    expect(result.cyclesRun).toBeGreaterThanOrEqual(2);
    expect(result.decision).not.toBe('REJECTED_NEEDS_REVISION');

    const planRes = await request(app).get(`/api/events/${eventId}/plan`);
    expect(planRes.status).toBe(200);
    // Verify speakers are never auto-confirmed
    expect(planRes.body.speakers.every((s: { confirmation_status: string }) => s.confirmation_status === 'Invited')).toBe(true);
    // Verify Devil's Advocate rejection and Workhorse correction were logged
    const msgTypes = planRes.body.agentMessages.map((m: { message_type: string }) => m.message_type);
    expect(msgTypes).toContain('AUDIT_REJECT');
    expect(msgTypes).toContain('CORRECTION');
    expect(msgTypes).toContain('AUDIT_PASS');
  });

  it('handles dynamic replanning when a keynote speaker becomes unavailable', async () => {
    const res = await request(app)
      .post(`/api/events/${DEMO_EVENT_ID}/replan`)
      .send({ type: 'speaker_unavailable', reason: 'Keynote speaker cancelled 30 minutes prior' });

    expect(res.status).toBe(200);
    expect(res.body.comparison.changedSection).toBe('Speaker & Keynote Schedule');
    expect(res.body.comparison.validationStatus).not.toBe('REJECTED_NEEDS_REVISION');
  });

  it('exports schedule and budget CSV safely and returns 404 for unknown events', async () => {
    const csvRes = await request(app).get(`/api/events/${DEMO_EVENT_ID}/export/schedule.csv`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');

    const missingRes = await request(app).get('/api/events/nonexistent_id/plan');
    expect(missingRes.status).toBe(404);
  });
});

describe('Autonomous Agent Mission Engine, Real Tool Registry & Approval Guardrails', () => {
  let db: Database.Database;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    db = setupTestDb();
    app = createApp(db);
  });

  it('solves speaker cancellation autonomously via real SQLite tool execution and verifies zero conflicts', async () => {
    // Mark one assigned speaker Declined before launching autonomous objective
    const ses = db.prepare('SELECT id, speaker_id FROM sessions WHERE event_id = ? AND speaker_id IS NOT NULL LIMIT 1').get(DEMO_EVENT_ID) as {
      id: string;
      speaker_id: string;
    };
    db.prepare(`UPDATE speakers SET confirmation_status = 'Declined' WHERE id = ?`).run(ses.speaker_id);

    const tasksBefore = (db.prepare('SELECT COUNT(*) as c FROM tasks WHERE event_id = ?').get(DEMO_EVENT_ID) as { c: number }).c;

    const res = await request(app)
      .post(`/api/events/${DEMO_EVENT_ID}/missions`)
      .send({ objective: 'We have a speaker cancellation. The event is tomorrow. Fix the schedule.', mode: 'demo' });

    expect(res.status).toBe(201);
    expect(res.body.mission.status).toBe('Completed');
    expect(res.body.mission.complexity).toBe('complex');
    expect(res.body.mission.timeline_json.map((t: { phase: string }) => t.phase)).toEqual(
      expect.arrayContaining(['Thinking', 'Planning', 'Reviewing', 'Executing', 'Verifying', 'Completed'])
    );

    // Verify real DB change occurred on the session & task table
    const updatedSes = db.prepare('SELECT speaker_id FROM sessions WHERE id = ?').get(ses.id) as { speaker_id: string };
    expect(updatedSes.speaker_id).not.toBe(ses.speaker_id);

    const tasksAfter = (db.prepare('SELECT COUNT(*) as c FROM tasks WHERE event_id = ?').get(DEMO_EVENT_ID) as { c: number }).c;
    expect(tasksAfter).toBe(tasksBefore + 1);
    expect(res.body.plan.validation.summary.critical).toBe(0);
  });

  it('uses adaptive direct path without unnecessary 3-agent cycles for simple budget audits', async () => {
    const res = await request(app)
      .post(`/api/events/${DEMO_EVENT_ID}/missions`)
      .send({ objective: 'Audit the current conference budget status', mode: 'demo' });

    expect(res.status).toBe(201);
    expect(res.body.mission.complexity).toBe('direct');
    expect(res.body.mission.status).toBe('Completed');
    const phases = res.body.mission.timeline_json.map((t: { phase: string }) => t.phase);
    expect(phases).not.toContain('Reviewing');
  });

  it('pauses on guarded expense mutation for human approval and writes to SQLite only after approval', async () => {
    const expBefore = (db.prepare('SELECT COUNT(*) as c FROM expenses WHERE event_id = ?').get(DEMO_EVENT_ID) as { c: number }).c;

    const pauseRes = await request(app)
      .post(`/api/events/${DEMO_EVENT_ID}/missions`)
      .send({ objective: 'Add expense ₹50000 for backup stage generators under Technical operations', mode: 'demo' });

    expect(pauseRes.status).toBe(201);
    expect(pauseRes.body.mission.status).toBe('Needs Approval');
    expect(pauseRes.body.mission.approvals[0].tool_name).toBe('update_expense');

    // No expense written while paused!
    const expWhilePaused = (db.prepare('SELECT COUNT(*) as c FROM expenses WHERE event_id = ?').get(DEMO_EVENT_ID) as { c: number }).c;
    expect(expWhilePaused).toBe(expBefore);

    // Approve & execute
    const approveRes = await request(app)
      .post(`/api/missions/${pauseRes.body.mission.id}/approve`)
      .send({ note: 'Approved by finance lead' });

    expect(approveRes.status).toBe(200);
    expect(approveRes.body.mission.status).toBe('Completed');

    const expAfter = (db.prepare('SELECT COUNT(*) as c FROM expenses WHERE event_id = ?').get(DEMO_EVENT_ID) as { c: number }).c;
    expect(expAfter).toBe(expBefore + 1);
  });

  it('blocks guarded session deletion cleanly when organizer rejects approval', async () => {
    const sesCountBefore = (db.prepare('SELECT COUNT(*) as c FROM sessions WHERE event_id = ?').get(DEMO_EVENT_ID) as { c: number }).c;

    const pauseRes = await request(app)
      .post(`/api/events/${DEMO_EVENT_ID}/missions`)
      .send({ objective: 'Delete the final closing keynote session', mode: 'demo' });

    expect(pauseRes.status).toBe(201);
    expect(pauseRes.body.mission.status).toBe('Needs Approval');

    const rejectRes = await request(app)
      .post(`/api/missions/${pauseRes.body.mission.id}/reject`)
      .send({ note: 'Keep closing keynote on agenda' });

    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.mission.status).toBe('Completed');
    expect(rejectRes.body.mission.approvals[0].status).toBe('rejected');

    const sesCountAfter = (db.prepare('SELECT COUNT(*) as c FROM sessions WHERE event_id = ?').get(DEMO_EVENT_ID) as { c: number }).c;
    expect(sesCountAfter).toBe(sesCountBefore);
  });

  it('lists missions and verified tool metadata', async () => {
    await request(app)
      .post(`/api/events/${DEMO_EVENT_ID}/missions`)
      .send({ objective: 'Create a task to verify VIP badge printing', mode: 'demo' });

    const listRes = await request(app).get(`/api/events/${DEMO_EVENT_ID}/missions`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.missions.length).toBeGreaterThanOrEqual(1);
    expect(listRes.body.tools.some((t: { name: string }) => t.name === 'assign_speaker')).toBe(true);
    expect(listRes.body.tools.some((t: { name: string; requiresApproval: boolean }) => t.name === 'publish_event' && t.requiresApproval)).toBe(true);
  });
});

describe('Registration Category Synchronization & Demo Self-Healing', () => {
  let db: Database.Database;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    db = setupTestDb();
    app = createApp(db);
  });

  it('returns all 7 demo registration categories with seeded baseline counts', async () => {
    const res = await request(app).get(`/api/events/${DEMO_EVENT_ID}/plan`);
    expect(res.status).toBe(200);
    const categories: Array<{ category_name: string; registered_count: number; capacity: number }> =
      res.body.registrationCategories;

    expect(categories.map((c) => c.category_name)).toEqual([
      'General',
      'VIP',
      'Student',
      'Speaker',
      'Sponsor',
      'Media',
      'Staff',
    ]);
    expect(Object.fromEntries(categories.map((c) => [c.category_name, c.registered_count]))).toEqual({
      General: 584,
      VIP: 108,
      Student: 126,
      Speaker: 30,
      Sponsor: 48,
      Media: 22,
      Staff: 64,
    });
  });

  it('preserves all 7 registration tiers and non-zero counts when AI agents regenerate or replan the demo conference', async () => {
    const result = await runMultiAgentPlanning(db, DEMO_EVENT_ID, {
      mode: 'demo',
      injectDemoConflict: false,
    });
    expect(result.decision).not.toBe('REJECTED_NEEDS_REVISION');

    const statsRes = await request(app).get(`/api/events/${DEMO_EVENT_ID}/registration/stats`);
    expect(statsRes.status).toBe(200);
    const categories: Array<{ category_name: string; registered_count: number }> = statsRes.body.categories;
    expect(categories.map((c) => c.category_name)).toEqual([
      'General',
      'VIP',
      'Student',
      'Speaker',
      'Sponsor',
      'Media',
      'Staff',
    ]);
    expect(Object.fromEntries(categories.map((c) => [c.category_name, c.registered_count]))).toEqual({
      General: 584,
      VIP: 108,
      Student: 126,
      Speaker: 30,
      Sponsor: 48,
      Media: 22,
      Staff: 64,
    });
  });

  it('self-heals an existing SQLite database whose registration categories were wiped to 5 zero-count rows', () => {
    db.prepare(`DELETE FROM registration_categories WHERE event_id = ?`).run(DEMO_EVENT_ID);
    const insertOld = db.prepare(
      `INSERT INTO registration_categories (id, event_id, category_name, capacity, registered_count, waitlist_limit)
       VALUES (?, ?, ?, ?, 0, 25)`
    );
    insertOld.run('old_gen', DEMO_EVENT_ID, 'General', 650);
    insertOld.run('old_vip', DEMO_EVENT_ID, 'VIP', 120);
    insertOld.run('old_stu', DEMO_EVENT_ID, 'Student', 130);
    insertOld.run('old_spk', DEMO_EVENT_ID, 'Speaker', 30);
    insertOld.run('old_stf', DEMO_EVENT_ID, 'Staff', 70);

    seedDemoConference(db);

    const rows = db
      .prepare(`SELECT category_name, registered_count FROM registration_categories WHERE event_id = ?`)
      .all(DEMO_EVENT_ID) as Array<{ category_name: string; registered_count: number }>;
    const counts = Object.fromEntries(rows.map((r) => [r.category_name, r.registered_count]));
    expect(rows.length).toBe(7);
    expect(counts).toEqual({
      General: 584,
      VIP: 108,
      Student: 126,
      Speaker: 30,
      Sponsor: 48,
      Media: 22,
      Staff: 64,
    });
  });

  it('increments registered_count on live attendee registration and syncs on status changes', async () => {
    const createRes = await request(app).post(`/api/events/${DEMO_EVENT_ID}/attendees`).send({
      name: 'Priya Nair',
      email: 'priya.nair@example.com',
      category: 'Sponsor',
      ticket_type: 'Partner Exhibitor',
      is_demo: false,
    });
    expect(createRes.status).toBe(201);
    const attendeeId = createRes.body.id as string;

    const afterCreate = await request(app).get(`/api/events/${DEMO_EVENT_ID}/registration/stats`);
    const sponsorAfterCreate = afterCreate.body.categories.find(
      (c: { category_name: string }) => c.category_name === 'Sponsor'
    );
    expect(sponsorAfterCreate.registered_count).toBe(49);

    const cancelRes = await request(app).put(`/api/attendees/${attendeeId}`).send({
      registration_status: 'Cancelled',
    });
    expect(cancelRes.status).toBe(200);

    const afterCancel = await request(app).get(`/api/events/${DEMO_EVENT_ID}/registration/stats`);
    const sponsorAfterCancel = afterCancel.body.categories.find(
      (c: { category_name: string }) => c.category_name === 'Sponsor'
    );
    expect(sponsorAfterCancel.registered_count).toBe(48);

    const reconfirmRes = await request(app).put(`/api/attendees/${attendeeId}`).send({
      registration_status: 'Confirmed',
    });
    expect(reconfirmRes.status).toBe(200);

    const afterReconfirm = await request(app).get(`/api/events/${DEMO_EVENT_ID}/registration/stats`);
    const sponsorAfterReconfirm = afterReconfirm.body.categories.find(
      (c: { category_name: string }) => c.category_name === 'Sponsor'
    );
    expect(sponsorAfterReconfirm.registered_count).toBe(49);
  });
});


