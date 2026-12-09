import crypto from 'crypto';
import type Database from 'better-sqlite3';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { z } from 'zod';
import { CreateEventSchema, type BudgetAllocation } from '../src/shared/types.ts';
import {
  listMissionsForEvent,
  resolveMissionApproval,
  runAutonomousMission,
} from './agents/autonomousEngine.ts';
import { listToolsMetadata } from './agents/toolRegistry.ts';
import {
  runDynamicReplan,
  runMultiAgentPlanning,
  subscribeEventStream,
  unsubscribeEventStream,
} from './orchestration/agentOrchestrator.ts';
import { getProviderStatus } from './services/aiProvider.ts';
import { calculateBudgetSummary, validateBudgetAllocations } from './services/budgetService.ts';
import { buildCsv, getFullConferencePlan } from './services/eventRepository.ts';
import {
  adjustCategoryCountOnStatusChange,
  reconcileEventRegistrationCategories,
} from './services/registrationService.ts';
import { loadEventSnapshotForValidation, runDeterministicValidation } from './services/validationService.ts';

function uid(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
}

function daysBetweenInclusive(start: string, end: string): number {
  const s = Date.parse(`${start}T00:00:00Z`);
  const e = Date.parse(`${end}T00:00:00Z`);
  if (Number.isNaN(s) || Number.isNaN(e) || e < s) return 1;
  return Math.floor((e - s) / 86400000) + 1;
}

export function createApp(db: Database.Database): express.Express {
  const app = express();

  app.use(
    helmet({
      contentSecurityPolicy: false,
      frameguard: false,
    })
  );
  app.use(cors());
  app.use(express.json({ limit: '2mb' }));

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use('/api', apiLimiter);

  // Health & Provider status (no secrets exposed)
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  app.get('/api/provider-status', (_req, res) => {
    res.json(getProviderStatus());
  });

  // EVENTS CRUD
  app.get('/api/events', (_req, res) => {
    const rows = db.prepare('SELECT * FROM events ORDER BY is_demo DESC, created_at DESC').all() as Array<Record<string, unknown>>;
    const events = rows.map((row) => ({
      ...row,
      configuration_json: JSON.parse(String(row.configuration_json)),
      is_demo: Boolean(row.is_demo),
    }));
    res.json({ events });
  });

  app.post('/api/events', (req, res, next) => {
    try {
      const parsed = CreateEventSchema.parse(req.body);
      if (parsed.end_date < parsed.start_date) {
        res.status(400).json({ error: 'End date must be on or after start date.' });
        return;
      }

      const id = uid('evt');
      const now = new Date().toISOString();
      const duration = daysBetweenInclusive(parsed.start_date, parsed.end_date);

      db.prepare(
        `INSERT INTO events (
          id, name, organization, description, category, format, start_date, end_date,
          timezone, duration, expected_attendees, total_budget, currency, venue_name,
          venue_capacity, configuration_json, status, validation_status, is_demo, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Draft', 'PENDING', 0, ?, ?)`
      ).run(
        id,
        parsed.name,
        parsed.organization,
        parsed.description,
        parsed.category,
        parsed.format,
        parsed.start_date,
        parsed.end_date,
        parsed.timezone,
        duration,
        parsed.expected_attendees,
        parsed.total_budget,
        parsed.currency,
        parsed.venue_name,
        parsed.venue_capacity,
        JSON.stringify(parsed.configuration_json),
        now,
        now
      );

      const created = getFullConferencePlan(db, id);
      res.status(201).json(created);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/events/:id', (req, res) => {
    const plan = getFullConferencePlan(db, req.params.id);
    if (!plan) {
      res.status(404).json({ error: 'Conference not found' });
      return;
    }
    res.json(plan);
  });

  app.put('/api/events/:id', (req, res, next) => {
    try {
      const existing = db.prepare('SELECT * FROM events WHERE id = ?').get(req.params.id) as Record<string, unknown> | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Conference not found' });
        return;
      }

      const updateSchema = z.object({
        name: z.string().min(2).max(160).optional(),
        organization: z.string().min(2).max(160).optional(),
        description: z.string().min(2).max(3000).optional(),
        currency: z.enum(['INR', 'USD']).optional(),
        expected_attendees: z.number().int().min(1).optional(),
        total_budget: z.number().min(0).optional(),
        venue_capacity: z.number().int().min(1).optional(),
        timezone: z.string().min(2).optional(),
      });
      const patch = updateSchema.parse(req.body);
      const now = new Date().toISOString();

      db.prepare(
        `UPDATE events SET
          name = COALESCE(?, name),
          organization = COALESCE(?, organization),
          description = COALESCE(?, description),
          currency = COALESCE(?, currency),
          expected_attendees = COALESCE(?, expected_attendees),
          total_budget = COALESCE(?, total_budget),
          venue_capacity = COALESCE(?, venue_capacity),
          timezone = COALESCE(?, timezone),
          updated_at = ?
        WHERE id = ?`
      ).run(
        patch.name ?? null,
        patch.organization ?? null,
        patch.description ?? null,
        patch.currency ?? null,
        patch.expected_attendees ?? null,
        patch.total_budget ?? null,
        patch.venue_capacity ?? null,
        patch.timezone ?? null,
        now,
        req.params.id
      );

      res.json(getFullConferencePlan(db, req.params.id));
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/events/:id', (req, res) => {
    const info = db.prepare('DELETE FROM events WHERE id = ?').run(req.params.id);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Conference not found' });
      return;
    }
    res.json({ deleted: true, id: req.params.id });
  });

  // AI PLANNING & VALIDATION
  app.post('/api/events/:id/plan', async (req, res, next) => {
    try {
      const bodySchema = z
        .object({
          mode: z.enum(['groq', 'grok', 'gemini', 'demo']).optional(),
          injectDemoConflict: z.boolean().optional(),
        })
        .optional();
      const opts = bodySchema.parse(req.body);
      const result = await runMultiAgentPlanning(db, req.params.id, opts);
      const fullPlan = getFullConferencePlan(db, req.params.id);
      res.json({ result, plan: fullPlan });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/events/:id/plan', (req, res) => {
    const plan = getFullConferencePlan(db, req.params.id);
    if (!plan) {
      res.status(404).json({ error: 'Conference not found' });
      return;
    }
    res.json(plan);
  });

  app.post('/api/events/:id/validate', (req, res) => {
    const snapshot = loadEventSnapshotForValidation(db, req.params.id);
    if (!snapshot) {
      res.status(404).json({ error: 'Conference not found' });
      return;
    }
    const report = runDeterministicValidation(snapshot);
    db.prepare(`UPDATE events SET validation_status = ?, status = ?, updated_at = ? WHERE id = ?`).run(
      report.decision,
      report.decision === 'REJECTED_NEEDS_REVISION' ? 'Needs Revision' : 'Approved',
      new Date().toISOString(),
      req.params.id
    );
    res.json(report);
  });

  app.post('/api/events/:id/replan', async (req, res, next) => {
    try {
      const schema = z.object({
        type: z.enum(['speaker_unavailable', 'room_unavailable', 'increase_attendees', 'reduce_budget', 'add_track', 'custom']),
        targetId: z.string().optional(),
        newValue: z.union([z.number(), z.string()]).optional(),
        reason: z.string().min(3).max(500),
      });
      const parsed = schema.parse(req.body);
      const comparison = await runDynamicReplan(db, req.params.id, parsed);
      const plan = getFullConferencePlan(db, req.params.id);
      res.json({ comparison, plan });
    } catch (err) {
      next(err);
    }
  });

  // AGENTS & SSE STREAM
  app.get('/api/events/:id/agents', (req, res) => {
    const agents = db.prepare('SELECT * FROM agents WHERE event_id = ?').all(req.params.id);
    res.json({ agents });
  });

  app.get('/api/events/:id/agents/activity', (req, res) => {
    const runs = (db.prepare('SELECT * FROM agent_runs WHERE event_id = ? ORDER BY created_at DESC').all(req.params.id) as Array<Record<string, unknown>>).map(
      (r) => ({
        ...r,
        input_json: JSON.parse(String(r.input_json || '{}')),
        output_json: JSON.parse(String(r.output_json || '{}')),
      })
    );
    res.json({ runs });
  });

  app.get('/api/events/:id/agents/messages', (req, res) => {
    const messages = (db.prepare('SELECT * FROM agent_messages WHERE event_id = ? ORDER BY created_at ASC').all(req.params.id) as Array<Record<string, unknown>>).map(
      (m) => ({
        ...m,
        message_json: JSON.parse(String(m.message_json || '{}')),
      })
    );
    res.json({ messages });
  });

  app.get('/api/events/:id/agents/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    subscribeEventStream(req.params.id, res);
    res.write(`event: connected\ndata: ${JSON.stringify({ eventId: req.params.id })}\n\n`);

    const keepalive = setInterval(() => {
      res.write(': keepalive\n\n');
    }, 20000);

    req.on('close', () => {
      clearInterval(keepalive);
      unsubscribeEventStream(req.params.id, res);
    });
  });

  // AUTONOMOUS MISSIONS & HUMAN APPROVAL QUEUE
  app.get('/api/events/:id/missions', (req, res) => {
    const ev = db.prepare('SELECT id FROM events WHERE id = ?').get(req.params.id);
    if (!ev) {
      res.status(404).json({ error: 'Conference not found' });
      return;
    }
    res.json({
      missions: listMissionsForEvent(db, req.params.id),
      tools: listToolsMetadata(),
    });
  });

  app.post('/api/events/:id/missions', async (req, res, next) => {
    try {
      const ev = db.prepare('SELECT id FROM events WHERE id = ?').get(req.params.id);
      if (!ev) {
        res.status(404).json({ error: 'Conference not found' });
        return;
      }
      const schema = z.object({
        objective: z.string().min(3).max(2000),
        mode: z.enum(['groq', 'grok', 'gemini', 'demo']).optional(),
      });
      const parsed = schema.parse(req.body);
      const mission = await runAutonomousMission(db, req.params.id, parsed.objective, parsed.mode);
      const plan = getFullConferencePlan(db, req.params.id);
      res.status(201).json({ mission, plan });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/missions/:missionId/approve', async (req, res, next) => {
    try {
      const schema = z.object({ note: z.string().max(500).optional() }).optional();
      const parsed = schema.parse(req.body);
      const mission = await resolveMissionApproval(db, req.params.missionId, 'approved', parsed?.note);
      const plan = getFullConferencePlan(db, mission.event_id);
      res.json({ mission, plan });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/missions/:missionId/reject', async (req, res, next) => {
    try {
      const schema = z.object({ note: z.string().max(500).optional() }).optional();
      const parsed = schema.parse(req.body);
      const mission = await resolveMissionApproval(db, req.params.missionId, 'rejected', parsed?.note);
      const plan = getFullConferencePlan(db, mission.event_id);
      res.json({ mission, plan });
    } catch (err) {
      next(err);
    }
  });

  // TRACKS
  app.get('/api/events/:id/tracks', (req, res) => {
    const tracks = db.prepare('SELECT * FROM tracks WHERE event_id = ?').all(req.params.id);
    res.json({ tracks });
  });

  app.post('/api/events/:id/tracks', (req, res, next) => {
    try {
      const schema = z.object({
        name: z.string().min(2).max(120),
        description: z.string().default(''),
        category: z.string().default('General'),
        coordinator: z.string().default('Track Coordinator'),
        expected_attendees: z.number().int().min(0).default(150),
      });
      const body = schema.parse(req.body);
      const id = uid('trk');
      db.prepare(
        `INSERT INTO tracks (id, event_id, name, description, category, coordinator, status, expected_attendees) VALUES (?, ?, ?, ?, ?, ?, 'Active', ?)`
      ).run(id, req.params.id, body.name, body.description, body.category, body.coordinator, body.expected_attendees);
      res.status(201).json(db.prepare('SELECT * FROM tracks WHERE id = ?').get(id));
    } catch (err) {
      next(err);
    }
  });

  app.put('/api/tracks/:trackId', (req, res, next) => {
    try {
      const schema = z.object({
        name: z.string().min(2).optional(),
        description: z.string().optional(),
        category: z.string().optional(),
        coordinator: z.string().optional(),
        status: z.enum(['Active', 'Draft', 'Archived']).optional(),
        expected_attendees: z.number().int().min(0).optional(),
      });
      const body = schema.parse(req.body);
      db.prepare(
        `UPDATE tracks SET
          name = COALESCE(?, name),
          description = COALESCE(?, description),
          category = COALESCE(?, category),
          coordinator = COALESCE(?, coordinator),
          status = COALESCE(?, status),
          expected_attendees = COALESCE(?, expected_attendees)
        WHERE id = ?`
      ).run(
        body.name ?? null,
        body.description ?? null,
        body.category ?? null,
        body.coordinator ?? null,
        body.status ?? null,
        body.expected_attendees ?? null,
        req.params.trackId
      );
      res.json(db.prepare('SELECT * FROM tracks WHERE id = ?').get(req.params.trackId));
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/tracks/:trackId', (req, res) => {
    db.prepare('DELETE FROM tracks WHERE id = ?').run(req.params.trackId);
    res.json({ deleted: true });
  });

  // SPEAKERS
  app.get('/api/events/:id/speakers', (req, res) => {
    const speakers = (db.prepare('SELECT * FROM speakers WHERE event_id = ?').all(req.params.id) as Array<Record<string, unknown>>).map((s) => ({
      ...s,
      expertise_json: JSON.parse(String(s.expertise_json || '[]')),
      availability_json: JSON.parse(String(s.availability_json || '{}')),
    }));
    res.json({ speakers });
  });

  app.post('/api/events/:id/speakers', (req, res, next) => {
    try {
      const schema = z.object({
        name: z.string().min(2).max(120),
        designation: z.string().default('Speaker'),
        organization: z.string().default('Independent'),
        biography: z.string().default(''),
        email: z.string().email().or(z.string().min(3)),
        role_type: z.enum(['Keynote', 'Guest', 'Panelist', 'Workshop Instructor']).default('Guest'),
        expertise_json: z.array(z.string()).default([]),
        preferred_duration: z.number().int().min(15).max(240).default(45),
        confirmation_status: z.enum(['Invited', 'Pending', 'Confirmed', 'Declined']).default('Invited'),
      });
      const b = schema.parse(req.body);
      const id = uid('spk');
      db.prepare(
        `INSERT INTO speakers (
          id, event_id, name, designation, organization, biography, email,
          role_type, expertise_json, availability_json, preferred_duration,
          travel_requirements, accommodation_requirements, confirmation_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', '', ?)`
      ).run(
        id,
        req.params.id,
        b.name,
        b.designation,
        b.organization,
        b.biography,
        b.email,
        b.role_type,
        JSON.stringify(b.expertise_json),
        JSON.stringify({ days: [], start_time: '09:00', end_time: '18:00' }),
        b.preferred_duration,
        b.confirmation_status
      );
      const created = db.prepare('SELECT * FROM speakers WHERE id = ?').get(id) as Record<string, unknown>;
      res.status(201).json({
        ...created,
        expertise_json: JSON.parse(String(created.expertise_json || '[]')),
        availability_json: JSON.parse(String(created.availability_json || '{}')),
      });
    } catch (err) {
      next(err);
    }
  });

  app.put('/api/speakers/:speakerId', (req, res, next) => {
    try {
      const schema = z.object({
        name: z.string().min(2).optional(),
        designation: z.string().optional(),
        organization: z.string().optional(),
        email: z.string().optional(),
        role_type: z.enum(['Keynote', 'Guest', 'Panelist', 'Workshop Instructor']).optional(),
        confirmation_status: z.enum(['Invited', 'Pending', 'Confirmed', 'Declined']).optional(),
        preferred_duration: z.number().int().min(15).max(240).optional(),
      });
      const b = schema.parse(req.body);
      db.prepare(
        `UPDATE speakers SET
          name = COALESCE(?, name),
          designation = COALESCE(?, designation),
          organization = COALESCE(?, organization),
          email = COALESCE(?, email),
          role_type = COALESCE(?, role_type),
          confirmation_status = COALESCE(?, confirmation_status),
          preferred_duration = COALESCE(?, preferred_duration)
        WHERE id = ?`
      ).run(
        b.name ?? null,
        b.designation ?? null,
        b.organization ?? null,
        b.email ?? null,
        b.role_type ?? null,
        b.confirmation_status ?? null,
        b.preferred_duration ?? null,
        req.params.speakerId
      );
      const updated = db.prepare('SELECT * FROM speakers WHERE id = ?').get(req.params.speakerId) as Record<string, unknown>;
      res.json({
        ...updated,
        expertise_json: JSON.parse(String(updated.expertise_json || '[]')),
        availability_json: JSON.parse(String(updated.availability_json || '{}')),
      });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/speakers/:speakerId', (req, res) => {
    db.prepare('DELETE FROM speakers WHERE id = ?').run(req.params.speakerId);
    res.json({ deleted: true });
  });

  // SESSIONS
  app.get('/api/events/:id/sessions', (req, res) => {
    const sessions = db.prepare('SELECT * FROM sessions WHERE event_id = ? ORDER BY start_time ASC').all(req.params.id);
    res.json({ sessions });
  });

  app.post('/api/events/:id/sessions', (req, res, next) => {
    try {
      const schema = z.object({
        title: z.string().min(2).max(180),
        description: z.string().default(''),
        track_id: z.string().nullable().default(null),
        speaker_id: z.string().nullable().default(null),
        room_id: z.string().nullable().default(null),
        session_type: z.string().default('Technical Talk'),
        start_time: z.string(),
        end_time: z.string(),
        expected_attendees: z.number().int().min(0).default(100),
      });
      const b = schema.parse(req.body);
      const id = uid('ses');
      db.prepare(
        `INSERT INTO sessions (id, event_id, track_id, speaker_id, room_id, title, description, session_type, start_time, end_time, expected_attendees, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Scheduled')`
      ).run(id, req.params.id, b.track_id, b.speaker_id, b.room_id, b.title, b.description, b.session_type, b.start_time, b.end_time, b.expected_attendees);

      const snapshot = loadEventSnapshotForValidation(db, req.params.id)!;
      const validation = runDeterministicValidation(snapshot);
      res.status(201).json({ session: db.prepare('SELECT * FROM sessions WHERE id = ?').get(id), validation });
    } catch (err) {
      next(err);
    }
  });

  app.put('/api/sessions/:sessionId', (req, res, next) => {
    try {
      const existing = db.prepare('SELECT * FROM sessions WHERE id = ?').get(req.params.sessionId) as { event_id: string } | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Session not found' });
        return;
      }
      const schema = z.object({
        title: z.string().min(2).optional(),
        description: z.string().optional(),
        track_id: z.string().nullable().optional(),
        speaker_id: z.string().nullable().optional(),
        room_id: z.string().nullable().optional(),
        session_type: z.string().optional(),
        start_time: z.string().optional(),
        end_time: z.string().optional(),
        expected_attendees: z.number().int().min(0).optional(),
        status: z.enum(['Scheduled', 'Draft', 'Conflict', 'Cancelled']).optional(),
      });
      const b = schema.parse(req.body);
      db.prepare(
        `UPDATE sessions SET
          title = COALESCE(?, title),
          description = COALESCE(?, description),
          track_id = CASE WHEN ? THEN ? ELSE track_id END,
          speaker_id = CASE WHEN ? THEN ? ELSE speaker_id END,
          room_id = CASE WHEN ? THEN ? ELSE room_id END,
          session_type = COALESCE(?, session_type),
          start_time = COALESCE(?, start_time),
          end_time = COALESCE(?, end_time),
          expected_attendees = COALESCE(?, expected_attendees),
          status = COALESCE(?, status)
        WHERE id = ?`
      ).run(
        b.title ?? null,
        b.description ?? null,
        b.track_id !== undefined ? 1 : 0,
        b.track_id ?? null,
        b.speaker_id !== undefined ? 1 : 0,
        b.speaker_id ?? null,
        b.room_id !== undefined ? 1 : 0,
        b.room_id ?? null,
        b.session_type ?? null,
        b.start_time ?? null,
        b.end_time ?? null,
        b.expected_attendees ?? null,
        b.status ?? null,
        req.params.sessionId
      );

      const snapshot = loadEventSnapshotForValidation(db, existing.event_id)!;
      const validation = runDeterministicValidation(snapshot);
      db.prepare(`UPDATE events SET validation_status = ?, updated_at = ? WHERE id = ?`).run(
        validation.decision,
        new Date().toISOString(),
        existing.event_id
      );

      res.json({ session: db.prepare('SELECT * FROM sessions WHERE id = ?').get(req.params.sessionId), validation });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/sessions/:sessionId', (req, res) => {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(req.params.sessionId);
    res.json({ deleted: true });
  });

  app.post('/api/events/:id/sessions/validate', (req, res) => {
    const snapshot = loadEventSnapshotForValidation(db, req.params.id);
    if (!snapshot) {
      res.status(404).json({ error: 'Conference not found' });
      return;
    }
    res.json(runDeterministicValidation(snapshot));
  });

  // ROOMS
  app.get('/api/events/:id/rooms', (req, res) => {
    const rooms = (db.prepare('SELECT * FROM rooms WHERE event_id = ?').all(req.params.id) as Array<Record<string, unknown>>).map((r) => ({
      ...r,
      equipment_json: JSON.parse(String(r.equipment_json || '[]')),
      accessibility_json: JSON.parse(String(r.accessibility_json || '[]')),
      availability_json: JSON.parse(String(r.availability_json || '{}')),
    }));
    res.json({ rooms });
  });

  app.post('/api/events/:id/rooms', (req, res, next) => {
    try {
      const schema = z.object({
        name: z.string().min(2).max(120),
        room_type: z.enum(['Auditorium', 'Conference Room', 'Workshop Room', 'Breakout Room', 'Virtual Stage', 'Networking Lounge']),
        capacity: z.number().int().min(1),
        equipment_json: z.array(z.string()).default(['Projector', 'Microphone']),
        accessibility_json: z.array(z.string()).default(['Step-free access']),
      });
      const b = schema.parse(req.body);
      const id = uid('rm');
      db.prepare(
        `INSERT INTO rooms (id, event_id, name, room_type, capacity, equipment_json, accessibility_json, availability_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        req.params.id,
        b.name,
        b.room_type,
        b.capacity,
        JSON.stringify(b.equipment_json),
        JSON.stringify(b.accessibility_json),
        JSON.stringify({ start_time: '08:00', end_time: '19:00', available_days: [] })
      );
      const created = db.prepare('SELECT * FROM rooms WHERE id = ?').get(id) as Record<string, unknown>;
      res.status(201).json({
        ...created,
        equipment_json: JSON.parse(String(created.equipment_json || '[]')),
        accessibility_json: JSON.parse(String(created.accessibility_json || '[]')),
        availability_json: JSON.parse(String(created.availability_json || '{}')),
      });
    } catch (err) {
      next(err);
    }
  });

  app.put('/api/rooms/:roomId', (req, res, next) => {
    try {
      const schema = z.object({
        name: z.string().min(2).optional(),
        room_type: z.string().optional(),
        capacity: z.number().int().min(1).optional(),
        equipment_json: z.array(z.string()).optional(),
      });
      const b = schema.parse(req.body);
      db.prepare(
        `UPDATE rooms SET
          name = COALESCE(?, name),
          room_type = COALESCE(?, room_type),
          capacity = COALESCE(?, capacity),
          equipment_json = COALESCE(?, equipment_json)
        WHERE id = ?`
      ).run(
        b.name ?? null,
        b.room_type ?? null,
        b.capacity ?? null,
        b.equipment_json ? JSON.stringify(b.equipment_json) : null,
        req.params.roomId
      );
      const updated = db.prepare('SELECT * FROM rooms WHERE id = ?').get(req.params.roomId) as Record<string, unknown>;
      res.json({
        ...updated,
        equipment_json: JSON.parse(String(updated.equipment_json || '[]')),
        accessibility_json: JSON.parse(String(updated.accessibility_json || '[]')),
        availability_json: JSON.parse(String(updated.availability_json || '{}')),
      });
    } catch (err) {
      next(err);
    }
  });

  // REGISTRATION & ATTENDEES
  app.get('/api/events/:id/attendees', (req, res) => {
    const attendees = (db.prepare('SELECT * FROM attendees WHERE event_id = ? ORDER BY created_at DESC').all(req.params.id) as Array<Record<string, unknown>>).map(
      (a) => ({ ...a, is_demo: Boolean(a.is_demo) })
    );
    res.json({ attendees });
  });

  app.post('/api/events/:id/attendees', (req, res, next) => {
    try {
      const schema = z.object({
        name: z.string().min(2).max(120),
        email: z.string().email(),
        category: z.enum(['General', 'VIP', 'Student', 'Speaker', 'Sponsor', 'Media', 'Staff']).default('General'),
        ticket_type: z.string().default('Standard Pass'),
        is_demo: z.boolean().default(false),
      });
      const b = schema.parse(req.body);
      reconcileEventRegistrationCategories(db, req.params.id);
      const cat = db
        .prepare('SELECT * FROM registration_categories WHERE event_id = ? AND category_name = ?')
        .get(req.params.id, b.category) as { id: string; capacity: number; registered_count: number } | undefined;

      const regStatus = cat && cat.registered_count >= cat.capacity ? 'Waitlisted' : 'Confirmed';
      const id = uid('att');
      const now = new Date().toISOString();

      db.transaction(() => {
        db.prepare(
          `INSERT INTO attendees (id, event_id, name, email, category, registration_status, check_in_status, ticket_type, is_demo, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'Not Checked In', ?, ?, ?)`
        ).run(id, req.params.id, b.name, b.email, b.category, regStatus, b.ticket_type, b.is_demo ? 1 : 0, now);

        if (cat && regStatus === 'Confirmed') {
          db.prepare('UPDATE registration_categories SET registered_count = registered_count + 1 WHERE id = ?').run(cat.id);
        }
      })();

      const created = db.prepare('SELECT * FROM attendees WHERE id = ?').get(id) as Record<string, unknown>;
      res.status(201).json({ ...created, is_demo: Boolean(created.is_demo) });
    } catch (err) {
      next(err);
    }
  });

  app.put('/api/attendees/:attendeeId', (req, res, next) => {
    try {
      const schema = z.object({
        registration_status: z.enum(['Confirmed', 'Waitlisted', 'Cancelled']).optional(),
        check_in_status: z.enum(['Not Checked In', 'Checked In']).optional(),
      });
      const b = schema.parse(req.body);
      const existingAtt = db
        .prepare('SELECT event_id, category, registration_status FROM attendees WHERE id = ?')
        .get(req.params.attendeeId) as { event_id: string; category: string; registration_status: string } | undefined;
      if (!existingAtt) {
        res.status(404).json({ error: 'Attendee not found' });
        return;
      }

      db.transaction(() => {
        db.prepare(
          `UPDATE attendees SET
            registration_status = COALESCE(?, registration_status),
            check_in_status = COALESCE(?, check_in_status)
          WHERE id = ?`
        ).run(b.registration_status ?? null, b.check_in_status ?? null, req.params.attendeeId);

        if (b.registration_status) {
          adjustCategoryCountOnStatusChange(
            db,
            existingAtt.event_id,
            existingAtt.category,
            existingAtt.registration_status,
            b.registration_status
          );
        }
      })();

      const updated = db.prepare('SELECT * FROM attendees WHERE id = ?').get(req.params.attendeeId) as Record<string, unknown>;
      res.json({ ...updated, is_demo: Boolean(updated.is_demo) });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/events/:id/registration/stats', (req, res) => {
    const categories = reconcileEventRegistrationCategories(db, req.params.id);
    const liveCount = (db.prepare('SELECT COUNT(*) as c FROM attendees WHERE event_id = ? AND is_demo = 0').get(req.params.id) as { c: number }).c;
    const demoCount = (db.prepare('SELECT COUNT(*) as c FROM attendees WHERE event_id = ? AND is_demo = 1').get(req.params.id) as { c: number }).c;
    res.json({ categories, liveAttendeeRecords: liveCount, demoAttendeeRecords: demoCount });
  });

  // WORKSHOPS
  app.get('/api/events/:id/workshops', (req, res) => {
    const workshops = db.prepare('SELECT * FROM workshops WHERE event_id = ? ORDER BY start_time ASC').all(req.params.id);
    res.json({ workshops });
  });

  app.post('/api/events/:id/workshops', (req, res, next) => {
    try {
      const schema = z.object({
        title: z.string().min(2).max(160),
        description: z.string().default(''),
        topic: z.string().default('Technical Lab'),
        instructor_id: z.string().nullable().default(null),
        room_id: z.string().nullable().default(null),
        track_id: z.string().nullable().default(null),
        start_time: z.string(),
        end_time: z.string(),
        capacity: z.number().int().min(1).default(50),
        required_materials: z.string().default('Laptop'),
        prerequisites: z.string().default('None'),
      });
      const b = schema.parse(req.body);
      const id = uid('wsh');
      db.prepare(
        `INSERT INTO workshops (id, event_id, title, description, topic, instructor_id, room_id, track_id, start_time, end_time, capacity, registered_count, required_materials, prerequisites)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
      ).run(id, req.params.id, b.title, b.description, b.topic, b.instructor_id, b.room_id, b.track_id, b.start_time, b.end_time, b.capacity, b.required_materials, b.prerequisites);

      const snapshot = loadEventSnapshotForValidation(db, req.params.id)!;
      res.status(201).json({ workshop: db.prepare('SELECT * FROM workshops WHERE id = ?').get(id), validation: runDeterministicValidation(snapshot) });
    } catch (err) {
      next(err);
    }
  });

  app.put('/api/workshops/:workshopId', (req, res, next) => {
    try {
      const existing = db.prepare('SELECT * FROM workshops WHERE id = ?').get(req.params.workshopId) as { event_id: string } | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Workshop not found' });
        return;
      }
      const schema = z.object({
        title: z.string().min(2).optional(),
        instructor_id: z.string().nullable().optional(),
        room_id: z.string().nullable().optional(),
        start_time: z.string().optional(),
        end_time: z.string().optional(),
        capacity: z.number().int().min(1).optional(),
      });
      const b = schema.parse(req.body);
      db.prepare(
        `UPDATE workshops SET
          title = COALESCE(?, title),
          instructor_id = CASE WHEN ? THEN ? ELSE instructor_id END,
          room_id = CASE WHEN ? THEN ? ELSE room_id END,
          start_time = COALESCE(?, start_time),
          end_time = COALESCE(?, end_time),
          capacity = COALESCE(?, capacity)
        WHERE id = ?`
      ).run(
        b.title ?? null,
        b.instructor_id !== undefined ? 1 : 0,
        b.instructor_id ?? null,
        b.room_id !== undefined ? 1 : 0,
        b.room_id ?? null,
        b.start_time ?? null,
        b.end_time ?? null,
        b.capacity ?? null,
        req.params.workshopId
      );
      const snapshot = loadEventSnapshotForValidation(db, existing.event_id)!;
      res.json({ workshop: db.prepare('SELECT * FROM workshops WHERE id = ?').get(req.params.workshopId), validation: runDeterministicValidation(snapshot) });
    } catch (err) {
      next(err);
    }
  });

  // BUDGET
  app.get('/api/events/:id/budget', (req, res) => {
    const ev = db.prepare('SELECT total_budget, currency FROM events WHERE id = ?').get(req.params.id) as { total_budget: number; currency: string } | undefined;
    if (!ev) {
      res.status(404).json({ error: 'Conference not found' });
      return;
    }
    const allocations = db.prepare('SELECT * FROM budget_allocations WHERE event_id = ?').all(req.params.id) as BudgetAllocation[];
    const expenses = db.prepare('SELECT * FROM expenses WHERE event_id = ? ORDER BY expense_date DESC').all(req.params.id) as never[];
    const summary = calculateBudgetSummary(ev.total_budget, allocations, expenses);
    const issues = validateBudgetAllocations(ev.total_budget, allocations);
    res.json({ totalBudget: ev.total_budget, currency: ev.currency, allocations, expenses, summary, issues });
  });

  app.put('/api/events/:id/budget', (req, res, next) => {
    try {
      const schema = z.object({
        allocations: z.array(
          z.object({
            id: z.string().optional(),
            category: z.string().min(1),
            department: z.string().default('Finance'),
            estimated_amount: z.number().min(0),
            actual_amount: z.number().min(0).default(0),
            description: z.string().default(''),
          })
        ),
      });
      const { allocations } = schema.parse(req.body);
      const ev = db.prepare('SELECT total_budget FROM events WHERE id = ?').get(req.params.id) as { total_budget: number } | undefined;
      if (!ev) {
        res.status(404).json({ error: 'Conference not found' });
        return;
      }

      db.transaction(() => {
        db.prepare('DELETE FROM budget_allocations WHERE event_id = ?').run(req.params.id);
        const ins = db.prepare(
          `INSERT INTO budget_allocations (id, event_id, category, department, estimated_amount, actual_amount, description) VALUES (?, ?, ?, ?, ?, ?, ?)`
        );
        for (const a of allocations) {
          ins.run(a.id || uid('bdg'), req.params.id, a.category, a.department, a.estimated_amount, a.actual_amount, a.description);
        }
      })();

      const saved = db.prepare('SELECT * FROM budget_allocations WHERE event_id = ?').all(req.params.id) as BudgetAllocation[];
      const summary = calculateBudgetSummary(ev.total_budget, saved);
      const issues = validateBudgetAllocations(ev.total_budget, saved);
      res.json({ allocations: saved, summary, issues });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/events/:id/budget/expenses', (req, res, next) => {
    try {
      const schema = z.object({
        category: z.string().min(1),
        amount: z.number().min(0),
        description: z.string().min(1),
        expense_date: z.string(),
      });
      const b = schema.parse(req.body);
      const id = uid('exp');
      db.transaction(() => {
        db.prepare(`INSERT INTO expenses (id, event_id, category, amount, description, expense_date) VALUES (?, ?, ?, ?, ?, ?)`).run(
          id,
          req.params.id,
          b.category,
          b.amount,
          b.description,
          b.expense_date
        );
        db.prepare(`UPDATE budget_allocations SET actual_amount = actual_amount + ? WHERE event_id = ? AND category = ?`).run(
          b.amount,
          req.params.id,
          b.category
        );
      })();
      res.status(201).json(db.prepare('SELECT * FROM expenses WHERE id = ?').get(id));
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/events/:id/budget/recalculate', (req, res) => {
    const ev = db.prepare('SELECT total_budget FROM events WHERE id = ?').get(req.params.id) as { total_budget: number } | undefined;
    if (!ev) {
      res.status(404).json({ error: 'Conference not found' });
      return;
    }
    const allocations = db.prepare('SELECT * FROM budget_allocations WHERE event_id = ?').all(req.params.id) as BudgetAllocation[];
    const expenses = db.prepare('SELECT * FROM expenses WHERE event_id = ?').all(req.params.id) as never[];
    res.json({
      summary: calculateBudgetSummary(ev.total_budget, allocations, expenses),
      issues: validateBudgetAllocations(ev.total_budget, allocations),
    });
  });

  // TASKS
  app.get('/api/events/:id/tasks', (req, res) => {
    const tasks = (db.prepare('SELECT * FROM tasks WHERE event_id = ? ORDER BY due_date ASC').all(req.params.id) as Array<Record<string, unknown>>).map((t) => ({
      ...t,
      dependencies_json: JSON.parse(String(t.dependencies_json || '[]')),
    }));
    res.json({ tasks });
  });

  app.post('/api/events/:id/tasks', (req, res, next) => {
    try {
      const schema = z.object({
        title: z.string().min(2).max(160),
        description: z.string().default(''),
        department: z.string().default('Venue'),
        assigned_role: z.string().default('Coordinator'),
        priority: z.enum(['Critical', 'High', 'Medium', 'Low']).default('Medium'),
        status: z.enum(['Not Started', 'In Progress', 'Completed', 'Blocked']).default('Not Started'),
        due_date: z.string(),
        notes: z.string().default(''),
      });
      const b = schema.parse(req.body);
      const id = uid('tsk');
      db.prepare(
        `INSERT INTO tasks (id, event_id, title, description, department, assigned_role, priority, status, due_date, dependencies_json, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?)`
      ).run(id, req.params.id, b.title, b.description, b.department, b.assigned_role, b.priority, b.status, b.due_date, b.notes);
      res.status(201).json(db.prepare('SELECT * FROM tasks WHERE id = ?').get(id));
    } catch (err) {
      next(err);
    }
  });

  app.put('/api/tasks/:taskId', (req, res, next) => {
    try {
      const schema = z.object({
        status: z.enum(['Not Started', 'In Progress', 'Completed', 'Blocked']).optional(),
        priority: z.enum(['Critical', 'High', 'Medium', 'Low']).optional(),
        notes: z.string().optional(),
      });
      const b = schema.parse(req.body);
      db.prepare(
        `UPDATE tasks SET
          status = COALESCE(?, status),
          priority = COALESCE(?, priority),
          notes = COALESCE(?, notes)
        WHERE id = ?`
      ).run(b.status ?? null, b.priority ?? null, b.notes ?? null, req.params.taskId);
      res.json(db.prepare('SELECT * FROM tasks WHERE id = ?').get(req.params.taskId));
    } catch (err) {
      next(err);
    }
  });

  // RISKS
  app.get('/api/events/:id/risks', (req, res) => {
    const risks = db.prepare('SELECT * FROM risks WHERE event_id = ? ORDER BY created_at DESC').all(req.params.id);
    res.json({ risks });
  });

  app.put('/api/risks/:riskId', (req, res, next) => {
    try {
      const schema = z.object({
        status: z.enum(['Open', 'Resolved', 'Acknowledged']),
      });
      const b = schema.parse(req.body);
      db.prepare('UPDATE risks SET status = ? WHERE id = ?').run(b.status, req.params.riskId);
      res.json(db.prepare('SELECT * FROM risks WHERE id = ?').get(req.params.riskId));
    } catch (err) {
      next(err);
    }
  });

  // CSV EXPORTS
  app.get('/api/events/:id/export/schedule.csv', (req, res) => {
    const plan = getFullConferencePlan(db, req.params.id);
    if (!plan) {
      res.status(404).json({ error: 'Conference not found' });
      return;
    }
    const trkMap = new Map(plan.tracks.map((t) => [t.id, t.name]));
    const spkMap = new Map(plan.speakers.map((s) => [s.id, s.name]));
    const rmMap = new Map(plan.rooms.map((r) => [r.id, r.name]));

    const csv = buildCsv(
      ['Session ID', 'Title', 'Type', 'Track', 'Speaker', 'Room', 'Start Time', 'End Time', 'Expected Attendees', 'Status'],
      plan.sessions.map((s) => [
        s.id,
        s.title,
        s.session_type,
        s.track_id ? trkMap.get(s.track_id) ?? '' : 'Plenary',
        s.speaker_id ? spkMap.get(s.speaker_id) ?? '' : 'Unassigned',
        s.room_id ? rmMap.get(s.room_id) ?? '' : 'Unassigned',
        s.start_time,
        s.end_time,
        s.expected_attendees,
        s.status,
      ])
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="conference-schedule.csv"');
    res.send(csv);
  });

  app.get('/api/events/:id/export/speakers.csv', (req, res) => {
    const plan = getFullConferencePlan(db, req.params.id);
    if (!plan) {
      res.status(404).json({ error: 'Conference not found' });
      return;
    }
    const csv = buildCsv(
      ['Speaker ID', 'Name', 'Designation', 'Organization', 'Email', 'Role', 'Status', 'Preferred Duration'],
      plan.speakers.map((s) => [s.id, s.name, s.designation, s.organization, s.email, s.role_type, s.confirmation_status, s.preferred_duration])
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="conference-speakers.csv"');
    res.send(csv);
  });

  app.get('/api/events/:id/export/budget.csv', (req, res) => {
    const plan = getFullConferencePlan(db, req.params.id);
    if (!plan) {
      res.status(404).json({ error: 'Conference not found' });
      return;
    }
    const csv = buildCsv(
      ['Category', 'Department', 'Estimated', 'Actual', 'Description'],
      plan.budgetAllocations.map((b) => [b.category, b.department, b.estimated_amount, b.actual_amount, b.description])
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="conference-budget.csv"');
    res.send(csv);
  });

  app.get('/api/events/:id/export/attendees.csv', (req, res) => {
    const plan = getFullConferencePlan(db, req.params.id);
    if (!plan) {
      res.status(404).json({ error: 'Conference not found' });
      return;
    }
    const csv = buildCsv(
      ['ID', 'Name', 'Email', 'Category', 'Registration Status', 'Check-in Status', 'Ticket Type', 'Record Type'],
      plan.attendees.map((a) => [a.id, a.name, a.email, a.category, a.registration_status, a.check_in_status, a.ticket_type, a.is_demo ? 'Demo' : 'Live'])
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="conference-attendees.csv"');
    res.send(csv);
  });

  app.get('/api/events/:id/export/tasks.csv', (req, res) => {
    const plan = getFullConferencePlan(db, req.params.id);
    if (!plan) {
      res.status(404).json({ error: 'Conference not found' });
      return;
    }
    const csv = buildCsv(
      ['Task ID', 'Title', 'Department', 'Assigned Role', 'Priority', 'Status', 'Due Date'],
      plan.tasks.map((t) => [t.id, t.title, t.department, t.assigned_role, t.priority, t.status, t.due_date])
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="conference-tasks.csv"');
    res.send(csv);
  });

  // Error handler (never leaks stack traces)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: 'Validation failed', details: err.issues.map((i) => `${i.path.join('.')}: ${i.message}`) });
      return;
    }
    const msg = err instanceof Error ? err.message : 'Internal server error';
    res.status(500).json({ error: msg });
  });

  return app;
}
