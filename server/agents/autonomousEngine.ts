import crypto from 'crypto';
import type Database from 'better-sqlite3';
import { z } from 'zod';
import type {
  AgentApprovalRecord,
  AgentMission,
  AgentType,
  MissionComplexity,
  MissionStatus,
  MissionTimelineEntry,
  ProviderMode,
  ToolExecutionRecord,
} from '../../src/shared/types.ts';
import { broadcastSse } from '../orchestration/agentOrchestrator.ts';
import {
  executeStructuredAgentPrompt,
  getProviderStatus,
  sanitizeUserPromptBlock,
} from '../services/aiProvider.ts';
import { getFullConferencePlan } from '../services/eventRepository.ts';
import { loadEventSnapshotForValidation, runDeterministicValidation } from '../services/validationService.ts';
import { BACKEND_TOOLS, listToolsMetadata } from './toolRegistry.ts';

function uid(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
}

const MAX_TOOL_CALLS_PER_MISSION = 8;

const PlannedToolCallSchema = z.object({
  toolName: z.string(),
  args: z.record(z.string(), z.unknown()).default({}),
  rationale: z.string().default(''),
});

const MastermindMissionPlanSchema = z.object({
  problemIdentified: z.string().min(4),
  complexity: z.enum(['direct', 'standard', 'complex']),
  constraints: z.array(z.string()).default([]),
  assignedAgents: z.array(z.enum(['mastermind', 'workhorse', 'devils_advocate'])).min(1),
  steps: z.array(z.string()).min(1),
  toolCalls: z.array(PlannedToolCallSchema).max(MAX_TOOL_CALLS_PER_MISSION),
});

const DevilsAdvocatePreReviewSchema = z.object({
  approved: z.boolean(),
  risks: z.array(z.string()).default([]),
  recommendations: z.array(z.string()).default([]),
});

type PlannedToolCall = z.infer<typeof PlannedToolCallSchema>;

function deserializeMission(db: Database.Database, row: Record<string, unknown>): AgentMission {
  const missionId = String(row.id);
  const toolRows = db
    .prepare('SELECT * FROM tool_executions WHERE mission_id = ? ORDER BY created_at ASC')
    .all(missionId) as Array<Record<string, unknown>>;
  const approvalRows = db
    .prepare('SELECT * FROM agent_approvals WHERE mission_id = ? ORDER BY created_at ASC')
    .all(missionId) as Array<Record<string, unknown>>;

  return {
    id: missionId,
    event_id: String(row.event_id),
    objective: String(row.objective),
    problem_identified: String(row.problem_identified),
    complexity: String(row.complexity) as MissionComplexity,
    status: String(row.status) as MissionStatus,
    provider_used: String(row.provider_used) as ProviderMode,
    plan_json: JSON.parse(String(row.plan_json || '{}')),
    timeline_json: JSON.parse(String(row.timeline_json || '[]')),
    completion_report: row.completion_report ? String(row.completion_report) : null,
    error_message: row.error_message ? String(row.error_message) : null,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    toolExecutions: toolRows.map((t) => ({
      id: String(t.id),
      mission_id: String(t.mission_id),
      event_id: String(t.event_id),
      agent_type: String(t.agent_type) as AgentType,
      tool_name: String(t.tool_name),
      args_json: JSON.parse(String(t.args_json || '{}')),
      result_json: JSON.parse(String(t.result_json || '{}')),
      status: String(t.status) as ToolExecutionRecord['status'],
      error_message: t.error_message ? String(t.error_message) : null,
      rows_affected: Number(t.rows_affected || 0),
      created_at: String(t.created_at),
    })),
    approvals: approvalRows.map((a) => ({
      id: String(a.id),
      mission_id: String(a.mission_id),
      event_id: String(a.event_id),
      agent_type: String(a.agent_type) as AgentType,
      tool_name: String(a.tool_name),
      args_json: JSON.parse(String(a.args_json || '{}')),
      impact_summary: String(a.impact_summary),
      risk_assessment: String(a.risk_assessment),
      status: String(a.status) as AgentApprovalRecord['status'],
      decision_note: a.decision_note ? String(a.decision_note) : null,
      created_at: String(a.created_at),
      resolved_at: a.resolved_at ? String(a.resolved_at) : null,
    })),
  };
}

export function listMissionsForEvent(db: Database.Database, eventId: string): AgentMission[] {
  const rows = db
    .prepare('SELECT * FROM agent_missions WHERE event_id = ? ORDER BY created_at DESC LIMIT 25')
    .all(eventId) as Array<Record<string, unknown>>;
  return rows.map((r) => deserializeMission(db, r));
}

export function getMissionById(db: Database.Database, missionId: string): AgentMission | null {
  const row = db.prepare('SELECT * FROM agent_missions WHERE id = ?').get(missionId) as Record<string, unknown> | undefined;
  return row ? deserializeMission(db, row) : null;
}

function appendTimeline(
  db: Database.Database,
  missionId: string,
  eventId: string,
  phase: MissionStatus,
  agent: MissionTimelineEntry['agent'],
  title: string,
  detail: string
): AgentMission {
  const row = db.prepare('SELECT timeline_json FROM agent_missions WHERE id = ?').get(missionId) as { timeline_json: string };
  const timeline = JSON.parse(row.timeline_json || '[]') as MissionTimelineEntry[];
  timeline.push({
    id: uid('tl'),
    phase,
    agent,
    title,
    detail,
    timestamp: new Date().toISOString(),
  });
  db.prepare(`UPDATE agent_missions SET status = ?, timeline_json = ?, updated_at = ? WHERE id = ?`).run(
    phase,
    JSON.stringify(timeline),
    new Date().toISOString(),
    missionId
  );
  const updated = getMissionById(db, missionId)!;
  broadcastSse(eventId, 'mission_update', updated);
  return updated;
}

function logAgentInteraction(
  db: Database.Database,
  eventId: string,
  sender: AgentType | 'orchestrator',
  receiver: AgentType | 'orchestrator',
  messageType: 'DELEGATION' | 'EXECUTION' | 'AUDIT_REJECT' | 'AUDIT_PASS' | 'CORRECTION' | 'SYSTEM',
  summary: string,
  details: string,
  executionMode: ProviderMode
): void {
  const msg = {
    id: uid('msg'),
    event_id: eventId,
    sender_agent: sender,
    receiver_agent: receiver,
    message_type: messageType,
    message_json: { summary, details, executionMode },
    created_at: new Date().toISOString(),
  };
  db.prepare(
    `INSERT INTO agent_messages (id, event_id, sender_agent, receiver_agent, message_type, message_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(msg.id, eventId, sender, receiver, messageType, JSON.stringify(msg.message_json), msg.created_at);
  broadcastSse(eventId, 'agent_message', msg);
}

function recordToolExecution(
  db: Database.Database,
  missionId: string,
  eventId: string,
  agentType: AgentType,
  toolName: string,
  args: Record<string, unknown>,
  result: Record<string, unknown>,
  status: ToolExecutionRecord['status'],
  rowsAffected: number,
  errorMessage: string | null = null
): ToolExecutionRecord {
  const record: ToolExecutionRecord = {
    id: uid('tex'),
    mission_id: missionId,
    event_id: eventId,
    agent_type: agentType,
    tool_name: toolName,
    args_json: args,
    result_json: result,
    status,
    error_message: errorMessage,
    rows_affected: rowsAffected,
    created_at: new Date().toISOString(),
  };
  db.prepare(
    `INSERT INTO tool_executions (id, mission_id, event_id, agent_type, tool_name, args_json, result_json, status, error_message, rows_affected, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    record.id,
    missionId,
    eventId,
    agentType,
    toolName,
    JSON.stringify(args),
    JSON.stringify(result),
    status,
    errorMessage,
    rowsAffected,
    record.created_at
  );
  broadcastSse(eventId, 'tool_execution', record);
  return record;
}

function buildDeterministicMissionPlan(
  db: Database.Database,
  eventId: string,
  objective: string
): z.infer<typeof MastermindMissionPlanSchema> {
  const plan = getFullConferencePlan(db, eventId)!;
  const lower = objective.toLowerCase();

  const constraints = [
    `Event Dates: ${plan.event.start_date} to ${plan.event.end_date}`,
    `Venue Capacity: ${plan.event.venue_capacity} (${plan.event.expected_attendees} expected)`,
    `Total Budget: ${plan.event.currency} ${plan.event.total_budget.toLocaleString()} (Remaining: ${plan.budgetSummary.remainingBudget.toLocaleString()})`,
    `Open Critical Conflicts: ${plan.validation.summary.critical}`,
  ];

  // Pattern 1: Explicit publish request -> guarded publish_event
  if (/\bpublish\b|\block agenda\b|\bgo live\b/.test(lower)) {
    return {
      problemIdentified: 'Organizer requested publishing/locking the conference agenda publicly.',
      complexity: 'complex',
      constraints,
      assignedAgents: ['mastermind', 'devils_advocate', 'workhorse'],
      steps: [
        'Run final deterministic conflict validation across sessions, rooms, and speakers.',
        'Review readiness and pause for organizer approval before publishing conference status.',
      ],
      toolCalls: [
        { toolName: 'check_schedule_conflicts', args: {}, rationale: 'Verify zero critical conflicts before publishing.' },
        {
          toolName: 'publish_event',
          args: { releaseNotes: objective.slice(0, 240) },
          rationale: 'Publish conference agenda pending organizer sign-off.',
        },
      ],
    };
  }

  // Pattern 2: Expense / budget mutation -> guarded update_expense
  const amountMatch = objective.match(/(?:₹|\$|rs\.?|inr|usd)?\s*(\d[\d,]{2,})/i);
  if (/\bexpense\b|\bspend\b|\binvoice\b|\bpayment\b|\bpurchase\b/.test(lower) && amountMatch) {
    const numericAmount = Number(amountMatch[1].replace(/,/g, '')) || 25000;
    const matchedCat =
      plan.budgetAllocations.find((b) => lower.includes(b.category.toLowerCase()))?.category ??
      plan.budgetAllocations[0]?.category ??
      'Technical operations';
    return {
      problemIdentified: `Organizer requested recording a new financial expense (${plan.event.currency} ${numericAmount.toLocaleString()}) under ${matchedCat}.`,
      complexity: 'complex',
      constraints,
      assignedAgents: ['mastermind', 'devils_advocate', 'workhorse'],
      steps: [
        'Calculate current budget headroom before committing expenditure.',
        'Submit expense record to human approval guardrail.',
      ],
      toolCalls: [
        { toolName: 'calculate_event_budget', args: {}, rationale: 'Verify remaining budget headroom.' },
        {
          toolName: 'update_expense',
          args: {
            category: matchedCat,
            amount: numericAmount,
            description: objective.slice(0, 180),
          },
          rationale: 'Record requested expense pending financial approval.',
        },
      ],
    };
  }

  // Pattern 3: Delete session explicit request -> guarded delete_session
  if (/\bdelete\b|\bremove\b/.test(lower) && /\bsession\b|\btalk\b|\bkeynote\b/.test(lower)) {
    const matchedSession =
      plan.sessions.find((s) => lower.includes(s.title.toLowerCase())) ??
      plan.sessions[plan.sessions.length - 1];
    if (matchedSession) {
      return {
        problemIdentified: `Organizer requested removing session "${matchedSession.title}".`,
        complexity: 'complex',
        constraints,
        assignedAgents: ['mastermind', 'devils_advocate', 'workhorse'],
        steps: ['Audit impact of session removal.', 'Request approval before permanently deleting session record.'],
        toolCalls: [
          {
            toolName: 'delete_session',
            args: { session_id: matchedSession.id, reason: objective.slice(0, 200) },
            rationale: 'Delete requested session pending organizer approval.',
          },
        ],
      };
    }
  }

  // Pattern 4: Cancel specific speaker explicitly -> guarded cancel_speaker
  const namedSpeaker = plan.speakers.find((s) => lower.includes(s.name.toLowerCase()));
  if (/\bcancel\b|\bdrop out\b|\bwithdraw\b/.test(lower) && namedSpeaker) {
    return {
      problemIdentified: `Explicit cancellation request for speaker ${namedSpeaker.name}.`,
      complexity: 'complex',
      constraints,
      assignedAgents: ['mastermind', 'devils_advocate', 'workhorse'],
      steps: [
        `Inspect sessions assigned to ${namedSpeaker.name}.`,
        `Mark ${namedSpeaker.name} as Declined (requires approval), then reassign impacted sessions.`,
      ],
      toolCalls: [
        { toolName: 'inspect_event_state', args: {}, rationale: 'Gather current roster and impacted session snapshot.' },
        {
          toolName: 'cancel_speaker',
          args: { speaker_id: namedSpeaker.id, reason: objective.slice(0, 200) },
          rationale: 'Record speaker cancellation pending organizer confirmation.',
        },
      ],
    };
  }

  // Pattern 5: Speaker cancellation / schedule disruption fix (autonomous remediation!)
  if (/speaker|cancel|unavailable|tomorrow|conflict|double-book|overlap|fix the schedule|reschedule/.test(lower)) {
    const declinedSpeakers = plan.speakers.filter((s) => s.confirmation_status === 'Declined');
    const atRiskSpeakers =
      declinedSpeakers.length > 0
        ? declinedSpeakers
        : plan.speakers.filter((s) => s.confirmation_status !== 'Confirmed');

    const impactedSession =
      plan.sessions.find((ses) => atRiskSpeakers.some((sp) => sp.id === ses.speaker_id)) ??
      plan.sessions.find((ses) => Boolean(ses.speaker_id));

    const backupSpeaker = plan.speakers.find(
      (sp) =>
        sp.confirmation_status === 'Confirmed' &&
        sp.id !== impactedSession?.speaker_id &&
        !plan.sessions.some(
          (other) =>
            other.id !== impactedSession?.id &&
            other.speaker_id === sp.id &&
            impactedSession &&
            other.start_time < impactedSession.end_time &&
            impactedSession.start_time < other.end_time
        )
    );

    const calls: PlannedToolCall[] = [
      { toolName: 'check_schedule_conflicts', args: {}, rationale: 'Identify active speaker, room, and time overlaps.' },
    ];

    if (impactedSession && backupSpeaker) {
      calls.push({
        toolName: 'assign_speaker',
        args: { session_id: impactedSession.id, speaker_id: backupSpeaker.id },
        rationale: `Assign confirmed available speaker ${backupSpeaker.name} to "${impactedSession.title}".`,
      });
    }

    calls.push({
      toolName: 'resolve_schedule_conflicts',
      args: {},
      rationale: 'Clear any remaining speaker/room overlaps and capacity bottlenecks deterministically.',
    });

    calls.push({
      toolName: 'create_task',
      args: {
        title: 'Finalize replacement speaker briefing & stage cues',
        description: `Autonomous contingency action for objective: ${objective.slice(0, 160)}`,
        department: 'Speakers',
        assigned_role: 'Speaker Relations Coordinator',
        priority: 'Critical',
        due_date: plan.event.start_date,
        notes: 'Triggered by autonomous operations team after schedule recovery.',
      },
      rationale: 'Ensure backstage team briefs backup speaker prior to opening.',
    });

    calls.push({
      toolName: 'check_schedule_conflicts',
      args: {},
      rationale: 'Verify conflict-free timetable post-remediation.',
    });

    return {
      problemIdentified:
        declinedSpeakers.length > 0
          ? `${declinedSpeakers.length} declined speaker(s) creating broken schedule assignments before event start.`
          : 'Urgent speaker availability disruption risking broken or unconfirmed session coverage before event start.',
      complexity: 'complex',
      constraints,
      assignedAgents: ['mastermind', 'devils_advocate', 'workhorse'],
      steps: [
        'Inspect schedule for declined speakers, unconfirmed slots, and time/room overlaps.',
        'Reassign impacted session(s) to confirmed, conflict-free backup speakers.',
        'Run deterministic schedule conflict sweep and log a Critical backstage briefing task.',
        'Verify final timetable carries zero critical conflicts.',
      ],
      toolCalls: calls,
    };
  }

  // Pattern 6: Direct budget audit or report
  if (/budget|financial|report|summary|status|audit/.test(lower) && !/create|add|update|fix|assign/.test(lower)) {
    return {
      problemIdentified: 'Organizer requested a live operational and financial status check.',
      complexity: 'direct',
      constraints,
      assignedAgents: ['workhorse'],
      steps: ['Compute deterministic budget utilization.', 'Verify conflict status and generate live executive report.'],
      toolCalls: [
        { toolName: 'calculate_event_budget', args: {}, rationale: 'Compute up-to-date budget utilization and remaining reserve.' },
        { toolName: 'generate_event_report', args: {}, rationale: 'Compile live conference operational metrics.' },
      ],
    };
  }

  // Pattern 7: Direct task creation
  if (/\btask\b|\bchecklist\b|\btodo\b|\bremind\b/.test(lower)) {
    return {
      problemIdentified: 'Organizer requested creating an operational task for the team.',
      complexity: 'direct',
      constraints,
      assignedAgents: ['workhorse'],
      steps: ['Create structured department task in SQLite with due date and priority.'],
      toolCalls: [
        {
          toolName: 'create_task',
          args: {
            title: objective.slice(0, 120),
            description: objective,
            department: 'Operations',
            assigned_role: 'Operations Lead',
            priority: 'High',
            due_date: plan.event.start_date,
          },
          rationale: 'Persist requested action item directly.',
        },
      ],
    };
  }

  // Pattern 8: Attendee registration
  const emailMatch = objective.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  if (/register|attendee|check in/.test(lower) && emailMatch) {
    return {
      problemIdentified: 'Organizer requested attendee registration processing.',
      complexity: 'standard',
      constraints,
      assignedAgents: ['mastermind', 'workhorse'],
      steps: ['Register attendee under active capacity rules.'],
      toolCalls: [
        {
          toolName: 'manage_registration',
          args: {
            action: 'register_attendee',
            name: objective.split(emailMatch[0])[0].replace(/register|attendee/gi, '').trim() || 'VIP Delegate',
            email: emailMatch[0],
            category: /vip/i.test(objective) ? 'VIP' : /student/i.test(objective) ? 'Student' : 'General',
          },
          rationale: 'Insert attendee record and update registration tier counts.',
        },
      ],
    };
  }

  // Default comprehensive operational sweep
  return {
    problemIdentified: `General operational objective: ${objective.slice(0, 180)}`,
    complexity: 'standard',
    constraints,
    assignedAgents: ['mastermind', 'workhorse', 'devils_advocate'],
    steps: [
      'Inspect live conference database and detect schedule/budget/capacity risks.',
      'Resolve any automated schedule overlaps and generate a tracked follow-up task.',
      'Verify final conference validation state.',
    ],
    toolCalls: [
      { toolName: 'inspect_event_state', args: {}, rationale: 'Read current conference DB state.' },
      { toolName: 'check_schedule_conflicts', args: {}, rationale: 'Identify schedule or capacity conflicts.' },
      { toolName: 'resolve_schedule_conflicts', args: {}, rationale: 'Remediate any auto-fixable overlaps.' },
      {
        toolName: 'create_task',
        args: {
          title: `Operational action: ${objective.slice(0, 80)}`,
          description: objective,
          department: 'Operations',
          assigned_role: 'Program Manager',
          priority: 'High',
          due_date: plan.event.start_date,
        },
        rationale: 'Track organizer directive through completion.',
      },
      { toolName: 'generate_event_report', args: {}, rationale: 'Produce verified post-execution summary.' },
    ],
  };
}

async function synthesizePlanWithLlm(
  db: Database.Database,
  eventId: string,
  objective: string,
  preferredMode?: ProviderMode
): Promise<{ plan: z.infer<typeof MastermindMissionPlanSchema>; providerUsed: ProviderMode }> {
  const full = getFullConferencePlan(db, eventId)!;
  const fallback = buildDeterministicMissionPlan(db, eventId, objective);

  const status = getProviderStatus();
  const mode = preferredMode ?? status.activeMode;
  if (mode === 'demo') {
    return { plan: fallback, providerUsed: 'demo' };
  }

  const systemPrompt = `You are MASTERMIND, autonomous operations strategist for ConferencePilot AI.
Analyze the organizer's request, inspect the real database state provided, diagnose the actual operational problem, and output a JSON execution plan using ONLY the available backend tools and real IDs from the database snapshot.
Rules:
1. Do not force all 3 agents on simple "direct" tasks (e.g., pure budget check or creating one task -> complexity: "direct", assignedAgents: ["workhorse"]).
2. For multi-entity problems, schedule disruptions, cancellations, deletions, expenses, or publishing -> complexity: "complex", assignedAgents: ["mastermind", "devils_advocate", "workhorse"].
3. Guarded tools (delete_session, cancel_speaker, update_expense, publish_event) automatically pause for human approval — only call them if actually requested/needed.
4. NEVER invent IDs. Only use exact IDs present in the snapshot.
5. Return ONLY strict JSON matching:
{
  "problemIdentified": string,
  "complexity": "direct" | "standard" | "complex",
  "constraints": [string],
  "assignedAgents": ["mastermind" | "workhorse" | "devils_advocate"],
  "steps": [string],
  "toolCalls": [{ "toolName": string, "args": object, "rationale": string }]
}`;

  const userPrompt = JSON.stringify({
    organizerObjective: sanitizeUserPromptBlock(objective, 800),
    availableTools: listToolsMetadata(),
    snapshot: {
      event: {
        id: full.event.id,
        name: full.event.name,
        dates: `${full.event.start_date} to ${full.event.end_date}`,
        expectedAttendees: full.event.expected_attendees,
        venueCapacity: full.event.venue_capacity,
        totalBudget: full.event.total_budget,
        currency: full.event.currency,
        status: full.event.status,
        validationStatus: full.validation.decision,
      },
      criticalConflicts: full.validation.conflicts.slice(0, 8),
      speakers: full.speakers.slice(0, 15).map((s) => ({ id: s.id, name: s.name, role: s.role_type, status: s.confirmation_status })),
      rooms: full.rooms.map((r) => ({ id: r.id, name: r.name, cap: r.capacity, type: r.room_type })),
      sessions: full.sessions.slice(0, 18).map((s) => ({
        id: s.id,
        title: s.title,
        speaker_id: s.speaker_id,
        room_id: s.room_id,
        start: s.start_time,
        end: s.end_time,
      })),
      budgetCategories: full.budgetAllocations.map((b) => b.category),
      openTasks: full.tasks.slice(0, 10).map((t) => ({ id: t.id, title: t.title, status: t.status })),
    },
  });

  const llm = await executeStructuredAgentPrompt(systemPrompt, userPrompt, MastermindMissionPlanSchema, mode);
  if (!llm || llm.data.toolCalls.length === 0) {
    return { plan: fallback, providerUsed: 'demo' };
  }

  // Ensure every suggested tool exists in registry; otherwise safely fall back
  const allKnown = llm.data.toolCalls.every((c) => Boolean(BACKEND_TOOLS[c.toolName]));
  if (!allKnown) {
    return { plan: fallback, providerUsed: 'demo' };
  }

  return { plan: llm.data, providerUsed: llm.providerUsed };
}

async function runDevilsAdvocatePreReview(
  objective: string,
  plan: z.infer<typeof MastermindMissionPlanSchema>,
  providerMode: ProviderMode
): Promise<{ approved: boolean; risks: string[]; recommendations: string[] }> {
  const guardedCalls = plan.toolCalls.filter((c) => BACKEND_TOOLS[c.toolName]?.requiresApproval);
  const fallback = {
    approved: true,
    risks: [
      ...(guardedCalls.length > 0
        ? [`Contains ${guardedCalls.length} guarded high-impact operation(s): ${guardedCalls.map((g) => g.toolName).join(', ')} (will pause for organizer approval).`]
        : []),
      ...(plan.toolCalls.length > 4 ? ['Multiple interdependent schedule mutations require post-execution deterministic verification.'] : []),
    ],
    recommendations: [
      'Enforce deterministic validation after Workhorse completes DB writes.',
      ...(guardedCalls.length > 0 ? ['Hold high-impact mutations at Needs Approval gate until explicit human sign-off.'] : []),
    ],
  };

  if (providerMode === 'demo') return fallback;

  const llm = await executeStructuredAgentPrompt(
    `You are DEVIL'S ADVOCATE. Audit Mastermind's tool plan for scheduling overlaps, missing resources, unrealistic timelines, and destructive impacts. Return JSON: { "approved": boolean, "risks": [string], "recommendations": [string] }.`,
    JSON.stringify({ objective: sanitizeUserPromptBlock(objective, 400), plan }),
    DevilsAdvocatePreReviewSchema,
    providerMode
  );

  return llm?.data ?? fallback;
}

function buildCompletionReport(
  mission: AgentMission,
  executed: ToolExecutionRecord[],
  postValidationDecision: string,
  criticalCount: number
): string {
  const succeeded = executed.filter((e) => e.status === 'success');
  const failed = executed.filter((e) => e.status === 'failed' || e.status === 'blocked');
  const paused = executed.filter((e) => e.status === 'paused');

  const lines: string[] = [
    `Problem Diagnosed: ${mission.problem_identified}`,
    `Executed Tools: ${succeeded.length} succeeded, ${failed.length} failed/blocked, ${paused.length} awaiting approval.`,
  ];

  for (const s of succeeded) {
    lines.push(`- ${s.tool_name}: ${JSON.stringify(s.result_json)} (${s.rows_affected} row(s) updated)`);
  }
  for (const f of failed) {
    lines.push(`- FAILED ${f.tool_name}: ${f.error_message || 'Execution error'}`);
  }
  for (const p of paused) {
    lines.push(`- PAUSED ${p.tool_name}: Awaiting organizer approval.`);
  }
  lines.push(`Final Verification: ${postValidationDecision} (${criticalCount} critical conflict(s) remaining).`);
  return lines.join('\n');
}

export async function runAutonomousMission(
  db: Database.Database,
  eventId: string,
  objective: string,
  preferredMode?: ProviderMode
): Promise<AgentMission> {
  const snap = loadEventSnapshotForValidation(db, eventId);
  if (!snap) {
    throw new Error(`Conference ${eventId} not found.`);
  }

  const missionId = uid('msn');
  const now = new Date().toISOString();
  const initialTimeline: MissionTimelineEntry[] = [
    {
      id: uid('tl'),
      phase: 'Thinking',
      agent: 'orchestrator',
      title: 'Inspecting live event database',
      detail: `Loading ${snap.sessions.length} sessions, ${snap.speakers.length} speakers, ${snap.rooms.length} rooms, and validation state.`,
      timestamp: now,
    },
  ];

  db.prepare(
    `INSERT INTO agent_missions (
      id, event_id, objective, problem_identified, complexity, status, provider_used,
      plan_json, timeline_json, completion_report, error_message, created_at, updated_at
    ) VALUES (?, ?, ?, ?, 'standard', 'Thinking', ?, '{}', ?, NULL, NULL, ?, ?)`
  ).run(
    missionId,
    eventId,
    objective,
    'Analyzing organizer directive against live SQLite data...',
    preferredMode ?? getProviderStatus().activeMode,
    JSON.stringify(initialTimeline),
    now,
    now
  );

  try {
    // 1. Mastermind diagnosis & planning (Thinking -> Planning)
    const { plan, providerUsed } = await synthesizePlanWithLlm(db, eventId, objective, preferredMode);

    db.prepare(
      `UPDATE agent_missions SET problem_identified = ?, complexity = ?, provider_used = ?, plan_json = ?, updated_at = ? WHERE id = ?`
    ).run(
      plan.problemIdentified,
      plan.complexity,
      providerUsed,
      JSON.stringify({
        summary: plan.steps[0] || plan.problemIdentified,
        steps: plan.steps,
        assignedAgents: plan.assignedAgents,
        constraints: plan.constraints,
      }),
      new Date().toISOString(),
      missionId
    );

    appendTimeline(
      db,
      missionId,
      eventId,
      'Planning',
      plan.assignedAgents.includes('mastermind') ? 'mastermind' : 'workhorse',
      `Diagnosed (${plan.complexity} mode)`,
      `${plan.problemIdentified} Planned ${plan.toolCalls.length} backend tool step(s).`
    );

    logAgentInteraction(
      db,
      eventId,
      plan.assignedAgents.includes('mastermind') ? 'mastermind' : 'orchestrator',
      'workhorse',
      'DELEGATION',
      `Autonomous Mission Plan: ${plan.problemIdentified}`,
      `Complexity: ${plan.complexity} · Planned tools: ${plan.toolCalls.map((c) => c.toolName).join(', ')}`,
      providerUsed
    );

    // 2. Adaptive Devil's Advocate pre-review (skipped for simple 'direct' tasks)
    if (plan.complexity !== 'direct' || plan.toolCalls.some((c) => BACKEND_TOOLS[c.toolName]?.requiresApproval)) {
      const review = await runDevilsAdvocatePreReview(objective, plan, providerUsed);
      const currentMission = getMissionById(db, missionId)!;
      db.prepare(`UPDATE agent_missions SET plan_json = ?, updated_at = ? WHERE id = ?`).run(
        JSON.stringify({ ...currentMission.plan_json, devilsAdvocateReview: review }),
        new Date().toISOString(),
        missionId
      );

      appendTimeline(
        db,
        missionId,
        eventId,
        'Reviewing',
        'devils_advocate',
        'Pre-execution risk audit',
        review.risks.length > 0 ? review.risks.join(' ') : 'No blocking pre-execution risks detected.'
      );
    }

    // 3. Workhorse executes real tools with loop/duplicate guards & human approval pauses
    appendTimeline(
      db,
      missionId,
      eventId,
      'Executing',
      'workhorse',
      'Executing backend tools',
      `Dispatching ${Math.min(MAX_TOOL_CALLS_PER_MISSION, plan.toolCalls.length)} validated SQLite operation(s).`
    );

    const seenSignatures = new Set<string>();
    const executedRecords: ToolExecutionRecord[] = [];
    let pausedForApproval = false;

    for (const call of plan.toolCalls.slice(0, MAX_TOOL_CALLS_PER_MISSION)) {
      const toolDef = BACKEND_TOOLS[call.toolName];
      if (!toolDef) {
        executedRecords.push(
          recordToolExecution(db, missionId, eventId, 'workhorse', call.toolName, call.args, {}, 'failed', 0, `Unknown tool ${call.toolName}`)
        );
        continue;
      }

      const signature = `${call.toolName}:${JSON.stringify(call.args)}`;
      if (seenSignatures.has(signature)) {
        executedRecords.push(
          recordToolExecution(
            db,
            missionId,
            eventId,
            'workhorse',
            call.toolName,
            call.args,
            {},
            'blocked',
            0,
            'Duplicate repeat tool call blocked by loop guard.'
          )
        );
        continue;
      }
      seenSignatures.add(signature);

      const parsedArgs = toolDef.schema.safeParse(call.args);
      if (!parsedArgs.success) {
        executedRecords.push(
          recordToolExecution(
            db,
            missionId,
            eventId,
            'workhorse',
            call.toolName,
            call.args,
            {},
            'failed',
            0,
            `Argument validation failed: ${parsedArgs.error.issues.map((i: z.ZodIssue) => i.message).join('; ')}`
          )
        );
        continue;
      }

      if (toolDef.requiresApproval) {
        const impact = toolDef.summarizeImpact
          ? toolDef.summarizeImpact(parsedArgs.data, db, eventId)
          : {
              impact: `Execute ${toolDef.name} with arguments ${JSON.stringify(parsedArgs.data)}.`,
              risk: 'High-impact operation requires organizer approval before DB mutation.',
            };

        const approvalId = uid('apr');
        const created = new Date().toISOString();
        db.prepare(
          `INSERT INTO agent_approvals (id, mission_id, event_id, agent_type, tool_name, args_json, impact_summary, risk_assessment, status, decision_note, created_at, resolved_at)
           VALUES (?, ?, ?, 'workhorse', ?, ?, ?, ?, 'pending', NULL, ?, NULL)`
        ).run(approvalId, missionId, eventId, toolDef.name, JSON.stringify(parsedArgs.data), impact.impact, impact.risk, created);

        executedRecords.push(
          recordToolExecution(
            db,
            missionId,
            eventId,
            'workhorse',
            toolDef.name,
            parsedArgs.data as Record<string, unknown>,
            { approvalId, impactSummary: impact.impact },
            'paused',
            0,
            null
          )
        );

        broadcastSse(eventId, 'approval_required', {
          missionId,
          approvalId,
          toolName: toolDef.name,
          impactSummary: impact.impact,
          riskAssessment: impact.risk,
        });

        appendTimeline(
          db,
          missionId,
          eventId,
          'Needs Approval',
          'workhorse',
          `Paused for approval: ${toolDef.name}`,
          impact.impact
        );

        pausedForApproval = true;
        break;
      }

      const outcome = toolDef.execute(parsedArgs.data, db, eventId, 'workhorse');
      executedRecords.push(
        recordToolExecution(
          db,
          missionId,
          eventId,
          'workhorse',
          toolDef.name,
          parsedArgs.data as Record<string, unknown>,
          outcome.data,
          outcome.ok ? 'success' : 'failed',
          outcome.rowsAffected,
          outcome.error ?? null
        )
      );
    }

    if (pausedForApproval) {
      const postSnap = loadEventSnapshotForValidation(db, eventId)!;
      const report = runDeterministicValidation(postSnap);
      const currentMission = getMissionById(db, missionId)!;
      const summary = buildCompletionReport(currentMission, executedRecords, report.decision, report.summary.critical);
      db.prepare(`UPDATE agent_missions SET completion_report = ?, updated_at = ? WHERE id = ?`).run(
        summary,
        new Date().toISOString(),
        missionId
      );
      return getMissionById(db, missionId)!;
    }

    // 4. Deterministic validation + Devil's Advocate final verification
    appendTimeline(
      db,
      missionId,
      eventId,
      'Verifying',
      'devils_advocate',
      'Verifying final database state',
      'Checking all schedule overlaps, room capacities, speaker assignments, and budget rules.'
    );

    const postSnap = loadEventSnapshotForValidation(db, eventId)!;
    const postReport = runDeterministicValidation(postSnap);
    const hasHardToolFailure =
      executedRecords.length > 0 &&
      executedRecords.every((r) => r.status === 'failed' || r.status === 'blocked');

    const finalPhase: MissionStatus = hasHardToolFailure ? 'Failed' : 'Completed';
    const currentMission = getMissionById(db, missionId)!;
    const reportText = buildCompletionReport(currentMission, executedRecords, postReport.decision, postReport.summary.critical);

    db.prepare(`UPDATE agent_missions SET completion_report = ?, error_message = ?, updated_at = ? WHERE id = ?`).run(
      reportText,
      hasHardToolFailure ? 'All planned backend tool calls failed verification.' : null,
      new Date().toISOString(),
      missionId
    );

    appendTimeline(
      db,
      missionId,
      eventId,
      finalPhase,
      'devils_advocate',
      finalPhase === 'Completed' ? 'Verified and completed' : 'Mission failed',
      `Database verification: ${postReport.decision} (${postReport.summary.critical} critical conflict(s)).`
    );

    logAgentInteraction(
      db,
      eventId,
      'devils_advocate',
      'orchestrator',
      finalPhase === 'Completed' && postReport.summary.critical === 0 ? 'AUDIT_PASS' : 'AUDIT_REJECT',
      `Mission ${finalPhase}: ${objective.slice(0, 90)}`,
      reportText,
      providerUsed
    );

    return getMissionById(db, missionId)!;
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Mission execution error';
    db.prepare(`UPDATE agent_missions SET error_message = ?, completion_report = ?, updated_at = ? WHERE id = ?`).run(
      msg,
      `Mission failed before completion: ${msg}`,
      new Date().toISOString(),
      missionId
    );
    return appendTimeline(db, missionId, eventId, 'Failed', 'system', 'Mission failed', msg);
  }
}

export async function resolveMissionApproval(
  db: Database.Database,
  missionId: string,
  decision: 'approved' | 'rejected',
  decisionNote?: string
): Promise<AgentMission> {
  const mission = getMissionById(db, missionId);
  if (!mission) {
    throw new Error(`Mission ${missionId} not found.`);
  }
  const pending = (mission.approvals ?? []).find((a) => a.status === 'pending');
  if (!pending) {
    throw new Error(`No pending approval found on mission ${missionId}.`);
  }

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE agent_approvals SET status = ?, decision_note = ?, resolved_at = ? WHERE id = ?`
  ).run(decision, decisionNote ?? (decision === 'approved' ? 'Approved by organizer' : 'Rejected by organizer'), now, pending.id);

  if (decision === 'rejected') {
    recordToolExecution(
      db,
      missionId,
      mission.event_id,
      'workhorse',
      pending.tool_name,
      pending.args_json,
      { decision: 'rejected' },
      'blocked',
      0,
      'Rejected by organizer at human approval gate.'
    );
    const snap = loadEventSnapshotForValidation(db, mission.event_id)!;
    const val = runDeterministicValidation(snap);
    const reportText = `Organizer rejected ${pending.tool_name}. No guarded change was written to the database.\nVerification: ${val.decision} (${val.summary.critical} critical).`;
    db.prepare(`UPDATE agent_missions SET completion_report = ?, updated_at = ? WHERE id = ?`).run(reportText, now, missionId);
    appendTimeline(db, missionId, mission.event_id, 'Completed', 'orchestrator', 'Guarded operation rejected', reportText);
    return getMissionById(db, missionId)!;
  }

  // Approved -> execute the guarded tool and auto-remediate follow-ups if speaker cancelled
  appendTimeline(
    db,
    missionId,
    mission.event_id,
    'Executing',
    'workhorse',
    `Executing approved ${pending.tool_name}`,
    'Organizer sign-off verified; applying transaction to SQLite.'
  );

  const toolDef = BACKEND_TOOLS[pending.tool_name];
  if (!toolDef) {
    throw new Error(`Approved tool ${pending.tool_name} is missing.`);
  }
  const parsedArgs = toolDef.schema.parse(pending.args_json);
  const outcome = toolDef.execute(parsedArgs, db, mission.event_id, 'workhorse');
  recordToolExecution(
    db,
    missionId,
    mission.event_id,
    'workhorse',
    toolDef.name,
    pending.args_json,
    outcome.data,
    outcome.ok ? 'success' : 'failed',
    outcome.rowsAffected,
    outcome.error ?? null
  );

  // Follow-up autonomous recovery if speaker cancellation was just approved
  if (outcome.ok && toolDef.name === 'cancel_speaker') {
    const fixOutcome = BACKEND_TOOLS.resolve_schedule_conflicts.execute({}, db, mission.event_id, 'workhorse');
    recordToolExecution(
      db,
      missionId,
      mission.event_id,
      'workhorse',
      'resolve_schedule_conflicts',
      {},
      fixOutcome.data,
      fixOutcome.ok ? 'success' : 'failed',
      fixOutcome.rowsAffected,
      fixOutcome.error ?? null
    );
  }

  const finalSnap = loadEventSnapshotForValidation(db, mission.event_id)!;
  const finalReport = runDeterministicValidation(finalSnap);
  const reloaded = getMissionById(db, missionId)!;
  const summary = buildCompletionReport(reloaded, reloaded.toolExecutions ?? [], finalReport.decision, finalReport.summary.critical);
  const finalStatus: MissionStatus = outcome.ok ? 'Completed' : 'Failed';

  db.prepare(`UPDATE agent_missions SET completion_report = ?, error_message = ?, updated_at = ? WHERE id = ?`).run(
    summary,
    outcome.ok ? null : outcome.error ?? 'Approved tool execution failed.',
    new Date().toISOString(),
    missionId
  );

  appendTimeline(
    db,
    missionId,
    mission.event_id,
    finalStatus,
    'devils_advocate',
    finalStatus === 'Completed' ? 'Approved execution verified' : 'Approved execution failed',
    outcome.ok ? `Database verified: ${finalReport.decision}.` : outcome.error || 'Execution error'
  );

  return getMissionById(db, missionId)!;
}
