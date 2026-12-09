import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Clock,
  Cpu,
  Play,
  RefreshCw,
  Send,
  ShieldAlert,
  Terminal,
  Wrench,
  XCircle,
  Zap,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useConference } from '../context/ConferenceContext';
import { api } from '../services/api';
import type { AgentMessage, AgentMission, MissionStatus } from '../shared/types';
import { formatTimeShort } from '../utils/format';

const TIMELINE_STAGES: MissionStatus[] = ['Thinking', 'Planning', 'Reviewing', 'Executing', 'Verifying', 'Completed'];

const QUICK_OBJECTIVES = [
  {
    label: 'Speaker Cancellation Recovery',
    prompt: 'We have a speaker cancellation. The event is tomorrow. Fix the schedule.',
    note: 'Complex multi-agent remediation',
  },
  {
    label: 'Budget & Conflict Audit',
    prompt: 'Audit the current budget and verify whether any critical schedule conflicts remain.',
    note: 'Direct verification path',
  },
  {
    label: 'Record Emergency Expense',
    prompt: 'Add expense ₹75,000 for backup power generators under Technical operations.',
    note: 'Tests Needs Approval guardrail',
  },
  {
    label: 'Publish Conference Agenda',
    prompt: 'Publish the validated conference agenda and mark event approved.',
    note: 'Tests publish approval gate',
  },
];

export default function AgentWorkspacePage() {
  const {
    plan,
    activeEventId,
    missions,
    toolsCatalog,
    missionBusy,
    launchAutonomousMission,
    approveMissionAction,
    rejectMissionAction,
    upsertLiveMission,
    refreshPlan,
    providerStatus,
    notify,
  } = useConference();

  const [liveMessages, setLiveMessages] = useState<AgentMessage[]>([]);
  const [objectiveInput, setObjectiveInput] = useState('');
  const [selectedMissionId, setSelectedMissionId] = useState<string | null>(null);
  const [runningPlan, setRunningPlan] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [customReason, setCustomReason] = useState('');
  const [comparison, setComparison] = useState<{
    revisionId: string;
    changedSection: string;
    previousValue: Record<string, unknown>;
    newValue: Record<string, unknown>;
    affectedSessions: string[];
    newRisksCount: number;
    validationStatus: string;
    fixesApplied: string[];
  } | null>(null);

  useEffect(() => {
    if (plan?.agentMessages) {
      setLiveMessages(plan.agentMessages);
    }
  }, [plan?.agentMessages]);

  useEffect(() => {
    if (missions.length > 0 && (!selectedMissionId || !missions.some((m) => m.id === selectedMissionId))) {
      setSelectedMissionId(missions[0].id);
    }
  }, [missions, selectedMissionId]);

  useEffect(() => {
    if (!activeEventId) return;
    const source = new EventSource(`/api/events/${activeEventId}/agents/stream`);

    source.addEventListener('agent_message', (evt) => {
      try {
        const msg = JSON.parse((evt as MessageEvent).data) as AgentMessage;
        setLiveMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      } catch {
        // ignore malformed stream payload
      }
    });

    source.addEventListener('mission_update', (evt) => {
      try {
        const mission = JSON.parse((evt as MessageEvent).data) as AgentMission;
        upsertLiveMission(mission);
        setSelectedMissionId(mission.id);
      } catch {
        // ignore malformed stream payload
      }
    });

    return () => source.close();
  }, [activeEventId, upsertLiveMission]);

  if (!plan) return null;

  const activeMission = missions.find((m) => m.id === selectedMissionId) ?? missions[0] ?? null;
  const pendingApproval = activeMission?.approvals?.find((a) => a.status === 'pending') ?? null;

  const handleLaunchObjective = async (promptText: string) => {
    if (!promptText.trim() || missionBusy) return;
    const result = await launchAutonomousMission(promptText.trim());
    if (result) {
      setSelectedMissionId(result.id);
      setObjectiveInput('');
    }
  };

  const handleRunOrchestration = async (injectConflict: boolean) => {
    setRunningPlan(true);
    try {
      const res = await api.runPlanning(activeEventId, { injectDemoConflict: injectConflict });
      await refreshPlan();
      notify(`Orchestration finished (${res.result.decision}) in ${res.result.cyclesRun} cycle(s).`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Orchestration failed', 'error');
    } finally {
      setRunningPlan(false);
    }
  };

  const handleTriggerDisruption = async (
    type: 'speaker_unavailable' | 'room_unavailable' | 'increase_attendees' | 'reduce_budget' | 'add_track' | 'custom',
    reason: string,
    newValue?: number | string
  ) => {
    setSimulating(true);
    try {
      const res = await api.replanEvent(activeEventId, { type, reason, newValue });
      setComparison(res.comparison);
      await refreshPlan();
      notify(
        `Replan completed: ${res.comparison.validationStatus}`,
        res.comparison.validationStatus === 'REJECTED_NEEDS_REVISION' ? 'warning' : 'success'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Simulation failed', 'error');
    } finally {
      setSimulating(false);
    }
  };

  const phaseColor = (status: MissionStatus) => {
    if (status === 'Completed') return 'text-[#22C55E]';
    if (status === 'Needs Approval') return 'text-[#F59E0B]';
    if (status === 'Failed') return 'text-[#EF4444]';
    if (status === 'Reviewing') return 'text-[#EA580C]';
    if (status === 'Executing') return 'text-[#0F766E]';
    return 'text-[#C2410C]';
  };

  const agentCards = [
    {
      type: 'mastermind',
      title: 'Mastermind',
      role: 'Strategy & Decision Agent',
      icon: Cpu,
      accent: 'text-[#EA580C]',
    },
    {
      type: 'workhorse',
      title: 'Workhorse',
      role: 'Autonomous Tool Execution Agent',
      icon: Bot,
      accent: 'text-[#C2410C]',
    },
    {
      type: 'devils_advocate',
      title: "Devil's Advocate",
      role: 'Independent Audit & Verification Agent',
      icon: ShieldAlert,
      accent: 'text-[#0F766E]',
    },
  ] as const;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Autonomous AI Operations Console</h1>
          <p className="text-sm text-[#57534E] dark:text-[#A8A29E]">
            Engine: <span className="font-mono-num uppercase text-[#0F766E]">{providerStatus?.activeMode ?? 'demo'}</span> ·{' '}
            <span className="font-mono-num">{toolsCatalog.length}</span> verified backend tools · Real SQLite mutations
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={runningPlan}
            onClick={() => handleRunOrchestration(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#C2410C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9A3412] disabled:opacity-50 whitespace-nowrap"
          >
            <Play className="h-3.5 w-3.5" />
            {runningPlan ? 'Executing Agents...' : 'Run 3-Agent Conflict Test'}
          </button>
          <button
            type="button"
            disabled={runningPlan}
            onClick={() => handleRunOrchestration(false)}
            className="inline-flex items-center gap-2 rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] px-4 py-2 text-xs font-semibold hover:border-[#C2410C] disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Regenerate Full Plan
          </button>
        </div>
      </div>

      {/* Autonomous Mission Directive Input */}
      <div className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Terminal className="h-5 w-5 text-[#EA580C]" />
            <h2 className="font-display text-lg font-semibold">Assign Objective or Operational Problem</h2>
          </div>
          <span className="text-xs text-[#57534E] dark:text-[#A8A29E]">
            Mastermind diagnoses constraints · Devil&apos;s Advocate audits risk · Workhorse executes database tools
          </span>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleLaunchObjective(objectiveInput);
          }}
          className="flex flex-col sm:flex-row gap-3"
        >
          <input
            value={objectiveInput}
            onChange={(e) => setObjectiveInput(e.target.value)}
            disabled={missionBusy}
            placeholder='Describe a problem or goal (e.g. "We have a speaker cancellation. The event is tomorrow. Fix the schedule.")'
            className="flex-1 rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2410C]"
          />
          <button
            type="submit"
            disabled={missionBusy || !objectiveInput.trim()}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#EA580C] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#C2410C] disabled:opacity-50 whitespace-nowrap"
          >
            <Send className="h-3.5 w-3.5" />
            {missionBusy ? 'Agents Working...' : 'Deploy Autonomous Agents'}
          </button>
        </form>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          {QUICK_OBJECTIVES.map((item) => (
            <button
              key={item.label}
              type="button"
              disabled={missionBusy}
              onClick={() => void handleLaunchObjective(item.prompt)}
              className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] p-3 text-left hover:border-[#EA580C] transition-colors disabled:opacity-50"
            >
              <div className="text-xs font-semibold">{item.label}</div>
              <div className="mt-1 text-xs text-[#57534E] dark:text-[#A8A29E] line-clamp-2">{item.prompt}</div>
              <div className="mt-1.5 font-mono-num text-[11px] text-[#0F766E]">{item.note}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Active Autonomous Mission Execution Timeline & Tool Audit */}
      {activeMission && (
        <div className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-[#E6DFD3] dark:border-[#312B26] pb-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#57534E] dark:text-[#A8A29E]">
                <span className={`font-mono-num font-bold uppercase ${phaseColor(activeMission.status)}`}>
                  {activeMission.status}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num uppercase">Path: {activeMission.complexity}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num uppercase">Engine: {activeMission.provider_used}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">{formatTimeShort(activeMission.created_at)}</span>
              </div>
              <h2 className="font-display text-lg font-bold">{activeMission.objective}</h2>
              <p className="text-xs text-[#57534E] dark:text-[#A8A29E]">
                Diagnosed Problem: <span className="text-[#1C1917] dark:text-[#FBF9F5] font-medium">{activeMission.problem_identified}</span>
              </p>
            </div>

            {missions.length > 1 && (
              <select
                value={activeMission.id}
                onChange={(e) => setSelectedMissionId(e.target.value)}
                aria-label="Select mission execution history"
                className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-1.5 text-xs font-medium max-w-xs"
              >
                {missions.map((m) => (
                  <option key={m.id} value={m.id} className="dark:bg-[#1E1B18]">
                    [{m.status}] {m.objective.slice(0, 48)}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* 6-Stage Execution Status Bar */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {TIMELINE_STAGES.map((stage, idx) => {
              const reached = activeMission.timeline_json.some((t) => t.phase === stage);
              const isTerminalSpecial =
                idx === TIMELINE_STAGES.length - 1 &&
                (activeMission.status === 'Needs Approval' || activeMission.status === 'Failed');
              const label = isTerminalSpecial ? activeMission.status : stage;
              const activeTextColor =
                isTerminalSpecial && activeMission.status === 'Needs Approval'
                  ? 'border-[#F59E0B] text-[#F59E0B] bg-[#F59E0B]/10'
                  : isTerminalSpecial && activeMission.status === 'Failed'
                  ? 'border-[#EF4444] text-[#EF4444] bg-[#EF4444]/10'
                  : reached
                  ? 'border-[#22C55E]/60 text-[#22C55E] bg-[#22C55E]/10'
                  : 'border-[#E6DFD3] dark:border-[#312B26] text-[#A8A29E]';
              return (
                <div key={stage} className={`rounded-lg border px-2.5 py-2 text-center font-mono-num text-xs font-semibold ${activeTextColor}`}>
                  {label}
                </div>
              );
            })}
          </div>

          {/* Human Approval Guardrail Banner */}
          {pendingApproval && activeMission.status === 'Needs Approval' && (
            <div className="rounded-xl border border-[#F59E0B]/60 bg-[#F59E0B]/10 p-5 space-y-3">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#F59E0B]">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    Human Approval Required Before Database Mutation
                  </div>
                  <p className="text-sm font-medium">{pendingApproval.impact_summary}</p>
                  <p className="text-xs text-[#57534E] dark:text-[#CBD5E1]">
                    Devil&apos;s Advocate Risk Check: {pendingApproval.risk_assessment}
                  </p>
                  <div className="font-mono-num text-xs text-[#57534E] dark:text-[#A8A29E] pt-1">
                    Tool: {pendingApproval.tool_name} · Args: {JSON.stringify(pendingApproval.args_json)}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={missionBusy}
                  onClick={() => void approveMissionAction(activeMission.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#22C55E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#16A34A] disabled:opacity-50"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Approve & Execute Change
                </button>
                <button
                  type="button"
                  disabled={missionBusy}
                  onClick={() => void rejectMissionAction(activeMission.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#EF4444]/60 px-4 py-2 text-xs font-semibold text-[#EF4444] hover:bg-[#EF4444]/10 disabled:opacity-50"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Reject Action
                </button>
              </div>
            </div>
          )}

          {/* Split Details: Live Agent Timeline & Real Backend Tool Audit */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#57534E] dark:text-[#A8A29E]">
                <span className="flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" /> Live Agent Timeline
                </span>
                <span className="font-mono-num">{activeMission.timeline_json.length} steps</span>
              </div>
              <div className="divide-y divide-[#E6DFD3] dark:divide-[#312B26] rounded-lg border border-[#E6DFD3] dark:border-[#312B26]">
                {activeMission.timeline_json.map((step) => (
                  <div key={step.id} className="p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 font-semibold">
                        <span className={phaseColor(step.phase)}>{step.phase}</span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{step.agent.replace('_', ' ')}</span>
                      </div>
                      <span className="font-mono-num text-[#57534E] dark:text-[#A8A29E]">
                        {formatTimeShort(step.timestamp)}
                      </span>
                    </div>
                    <div className="font-medium">{step.title}</div>
                    <div className="text-[#57534E] dark:text-[#A8A29E]">{step.detail}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#57534E] dark:text-[#A8A29E]">
                <span className="flex items-center gap-1.5">
                  <Wrench className="h-3.5 w-3.5" /> Verified Backend Tool Executions
                </span>
                <span className="font-mono-num">{activeMission.toolExecutions?.length ?? 0} calls</span>
              </div>
              <div className="divide-y divide-[#E6DFD3] dark:divide-[#312B26] rounded-lg border border-[#E6DFD3] dark:border-[#312B26]">
                {(activeMission.toolExecutions ?? []).length === 0 ? (
                  <div className="p-4 text-xs text-[#57534E] dark:text-[#A8A29E]">No backend tools invoked yet.</div>
                ) : (
                  (activeMission.toolExecutions ?? []).map((tx) => (
                    <div key={tx.id} className="p-3 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-num font-bold text-[#0F766E]">{tx.tool_name}()</span>
                        <span
                          className={`font-mono-num font-semibold uppercase ${
                            tx.status === 'success'
                              ? 'text-[#22C55E]'
                              : tx.status === 'paused'
                              ? 'text-[#F59E0B]'
                              : 'text-[#EF4444]'
                          }`}
                        >
                          {tx.status} · {tx.rows_affected} row(s)
                        </span>
                      </div>
                      {Object.keys(tx.args_json).length > 0 && (
                        <div className="font-mono-num text-[11px] text-[#57534E] dark:text-[#A8A29E] truncate">
                          Args: {JSON.stringify(tx.args_json)}
                        </div>
                      )}
                      {tx.error_message ? (
                        <div className="text-[#EF4444]">{tx.error_message}</div>
                      ) : (
                        <div className="font-mono-num text-[11px] text-[#57534E] dark:text-[#D6D3D1] break-words">
                          Result: {JSON.stringify(tx.result_json)}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Completion / Outcome Report */}
          {activeMission.completion_report && (
            <div className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-[#FBF9F5] dark:bg-[#191614] p-4 space-y-1">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#15803D] dark:text-[#22C55E]">
                Verified Operations Report
              </div>
              <pre className="font-mono-num text-xs whitespace-pre-wrap leading-relaxed text-[#1C1917] dark:text-[#E7E5E4]">
                {activeMission.completion_report}
              </pre>
            </div>
          )}
        </div>
      )}

      {/* Three Agent Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {agentCards.map((card) => {
          const Icon = card.icon;
          const record = plan.agents.find((a) => a.agent_type === card.type);
          const runsCount = plan.agentRuns.filter((r) => r.agent_id === record?.id).length;
          return (
            <div key={card.type} className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-5 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Icon className={`h-5 w-5 ${card.accent}`} />
                  <h2 className="font-display text-base font-semibold">{card.title}</h2>
                </div>
                <span className="font-mono-num text-xs text-[#15803D] dark:text-[#22C55E]">{record?.status ?? 'Ready'}</span>
              </div>
              <div className="text-xs text-[#57534E] dark:text-[#A8A29E]">
                {card.role} · {runsCount} run(s)
              </div>
              <p className="text-xs leading-relaxed pt-1">{record?.current_task || 'Standing by for autonomous mission.'}</p>
            </div>
          );
        })}
      </div>

      {/* Conflict Simulator & Dynamic Replanning */}
      <div className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Zap className="h-5 w-5 text-[#B45309] dark:text-[#F59E0B]" />
            <h2 className="font-display text-lg font-semibold">Conference Conflict Simulator & Dynamic Replanning</h2>
          </div>
          <span className="text-xs text-[#57534E] dark:text-[#A8A29E]">
            Inject disruptions to watch Devil&apos;s Advocate isolate conflicts and Workhorse resolve them
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            disabled={simulating}
            onClick={() => handleTriggerDisruption('speaker_unavailable', 'Keynote speaker became unavailable 30 minutes before scheduled session')}
            className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] p-3 text-left hover:border-[#B45309] dark:hover:border-[#F59E0B] transition-colors disabled:opacity-50"
          >
            <div className="text-xs font-semibold text-[#B45309] dark:text-[#F59E0B]">Keynote Unavailable</div>
            <div className="mt-1 text-xs text-[#57534E] dark:text-[#A8A29E]">
              Simulates keynote cancellation 30 min prior & automatic speaker reassignment
            </div>
          </button>

          <button
            type="button"
            disabled={simulating}
            onClick={() => handleTriggerDisruption('room_unavailable', 'Main conference hall capacity reduced due to AV maintenance')}
            className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] p-3 text-left hover:border-[#B91C1C] dark:hover:border-[#EF4444] transition-colors disabled:opacity-50"
          >
            <div className="text-xs font-semibold text-[#B91C1C] dark:text-[#EF4444]">Hall Capacity Drop</div>
            <div className="mt-1 text-xs text-[#57534E] dark:text-[#A8A29E]">
              Cuts primary hall seats by 75% and triggers room reallocation
            </div>
          </button>

          <button
            type="button"
            disabled={simulating}
            onClick={() =>
              handleTriggerDisruption(
                'increase_attendees',
                'Attendee surge: scale registration capacity by 50%',
                Math.round(plan.event.expected_attendees * 1.5)
              )
            }
            className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] p-3 text-left hover:border-[#0F766E] dark:hover:border-[#14B8A6] transition-colors disabled:opacity-50"
          >
            <div className="text-xs font-semibold text-[#0F766E] dark:text-[#14B8A6]">+50% Attendee Surge</div>
            <div className="mt-1 text-xs text-[#57534E] dark:text-[#A8A29E]">
              Scales attendee demand and rechecks venue capacity constraints
            </div>
          </button>

          <button
            type="button"
            disabled={simulating}
            onClick={() =>
              handleTriggerDisruption(
                'reduce_budget',
                'Finance directive: reduce total budget by 20%',
                Math.round(plan.event.total_budget * 0.8)
              )
            }
            className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] p-3 text-left hover:border-[#C2410C] dark:hover:border-[#EA580C] transition-colors disabled:opacity-50"
          >
            <div className="text-xs font-semibold text-[#C2410C] dark:text-[#EA580C]">-20% Budget Cut</div>
            <div className="mt-1 text-xs text-[#57534E] dark:text-[#A8A29E]">
              Rebalances department allocations deterministically without overspending
            </div>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-2 pt-2">
          <input
            value={customReason}
            onChange={(e) => setCustomReason(e.target.value)}
            placeholder="Custom replan request (e.g., Add a new Generative AI Governance track)..."
            className="flex-1 rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#C2410C]"
          />
          <button
            type="button"
            disabled={simulating || !customReason.trim()}
            onClick={() => {
              const isTrack = /track/i.test(customReason);
              void handleTriggerDisruption(
                isTrack ? 'add_track' : 'custom',
                customReason,
                isTrack ? customReason.replace(/add|track/gi, '').trim() || 'AI Governance Track' : undefined
              );
              setCustomReason('');
            }}
            className="rounded-lg bg-[#C2410C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9A3412] disabled:opacity-50 whitespace-nowrap"
          >
            Run Custom Replan
          </button>
        </div>

        {comparison && (
          <div className="mt-4 rounded-xl border border-[#0F766E]/40 bg-[#0F766E]/5 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <CheckCircle2 className="h-4 w-4 text-[#15803D] dark:text-[#22C55E]" />
                Before & After Replan Comparison · {comparison.changedSection}
              </div>
              <span className="font-mono-num text-xs text-[#0F766E] dark:text-[#14B8A6]">{comparison.validationStatus}</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#191614] p-3">
                <div className="font-semibold text-[#57534E] dark:text-[#A8A29E] mb-1">Original State</div>
                <pre className="font-mono-num whitespace-pre-wrap">{JSON.stringify(comparison.previousValue, null, 2)}</pre>
              </div>
              <div className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#191614] p-3">
                <div className="font-semibold text-[#15803D] dark:text-[#22C55E] mb-1">Revised State</div>
                <pre className="font-mono-num whitespace-pre-wrap">{JSON.stringify(comparison.newValue, null, 2)}</pre>
              </div>
            </div>
            {comparison.fixesApplied.length > 0 && (
              <div className="text-xs space-y-1">
                <div className="font-semibold">Automated Workhorse Corrections:</div>
                <ul className="list-disc pl-5 text-[#57534E] dark:text-[#A8A29E]">
                  {comparison.fixesApplied.map((f, idx) => (
                    <li key={idx}>{f}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Live Inter-Agent Collaboration Log */}
      <div className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold">Inter-Agent Collaboration Log</h2>
          <span className="font-mono-num text-xs text-[#57534E] dark:text-[#A8A29E]">{liveMessages.length} events</span>
        </div>

        <div className="divide-y divide-[#E6DFD3] dark:divide-[#312B26]">
          {liveMessages.slice().reverse().map((msg) => {
            const isReject = msg.message_type === 'AUDIT_REJECT';
            const isPass = msg.message_type === 'AUDIT_PASS';
            return (
              <div key={msg.id} className="py-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-2 text-sm">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold capitalize">{msg.sender_agent.replace('_', ' ')}</span>
                    <span aria-hidden="true">→</span>
                    <span className="font-semibold capitalize">{msg.receiver_agent.replace('_', ' ')}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`font-mono-num font-semibold ${
                        isReject
                          ? 'text-[#B91C1C] dark:text-[#EF4444]'
                          : isPass
                          ? 'text-[#15803D] dark:text-[#22C55E]'
                          : 'text-[#0F766E] dark:text-[#14B8A6]'
                      }`}
                    >
                      {msg.message_type}
                    </span>
                    {msg.message_json.cycle && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num text-[#57534E] dark:text-[#A8A29E]">Cycle {msg.message_json.cycle}</span>
                      </>
                    )}
                    {msg.message_json.executionMode && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num uppercase text-[#C2410C] dark:text-[#EA580C]">{msg.message_json.executionMode}</span>
                      </>
                    )}
                  </div>
                  <div className="font-medium flex items-center gap-1.5">
                    {isReject && <AlertTriangle className="h-3.5 w-3.5 text-[#B91C1C] dark:text-[#EF4444] shrink-0" />}
                    {isPass && <CheckCircle2 className="h-3.5 w-3.5 text-[#15803D] dark:text-[#22C55E] shrink-0" />}
                    <span>{msg.message_json.summary}</span>
                  </div>
                  {msg.message_json.details && (
                    <p className="text-xs text-[#57534E] dark:text-[#A8A29E]">{msg.message_json.details}</p>
                  )}
                </div>
                <div className="font-mono-num text-xs text-[#57534E] dark:text-[#A8A29E] shrink-0">
                  {formatTimeShort(msg.created_at)}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
