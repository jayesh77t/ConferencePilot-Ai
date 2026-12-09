import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CalendarDays,
  CheckCircle2,
  DoorOpen,
  Layers,
  Mic2,
  Play,
  ShieldCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useConference } from '../context/ConferenceContext';
import { formatCurrency, formatDateShort, formatTimeShort, getDaysCountdown } from '../utils/format';

const BRIEFING_SCENARIOS = [
  {
    id: 'speaker_drop',
    tabLabel: 'Speaker Cancellation',
    problem:
      'A keynote or track speaker drops out right before opening day, leaving scheduled sessions orphaned or creating double-bookings across parallel tracks.',
    howItWorks:
      'Mastermind inspects active speaker confirmations and session intervals. Devil’s Advocate checks risk around tight event deadlines. Workhorse executes assign_speaker and resolve_schedule_conflicts against SQLite, adds a critical backstage briefing task, and verifies zero overlaps.',
    guardrail: 'Runs autonomously (safe reversible reassignment)',
    prompt: 'We have a speaker cancellation. The event is tomorrow. Fix the schedule.',
  },
  {
    id: 'room_crunch',
    tabLabel: 'Conflict Sweep',
    problem:
      'Manual timetable edits often leave two sessions sharing a hall or a speaker scheduled in two rooms at once—errors usually missed until delegates arrive.',
    howItWorks:
      'Workhorse runs deterministic validation (check_schedule_conflicts) across all 40+ sessions and workshops, detects overlapping intervals or undersized rooms, reallocates halls automatically, and refreshes the Risk Center.',
    guardrail: 'Direct verification path (no bloated loops)',
    prompt: 'Check schedule conflicts and resolve any room or speaker overlaps.',
  },
  {
    id: 'budget_guard',
    tabLabel: 'Expense Guardrail',
    problem:
      'Ad-hoc emergency purchases (extra AV, backup power, extra catering) silently push multi-department conference budgets into deficit.',
    howItWorks:
      'Workhorse calculates real-time budget headroom first via calculate_event_budget, then queues update_expense behind a mandatory Human Approval gate summarizing total budget impact.',
    guardrail: 'Pauses at Needs Approval before modifying finances',
    prompt: 'Add expense ₹75,000 for backup power generators under Technical operations.',
  },
  {
    id: 'publish_gate',
    tabLabel: 'Agenda Publishing',
    problem:
      'Publishing a draft agenda publicly before all critical room, speaker, and capacity conflicts are resolved damages attendee trust.',
    howItWorks:
      'Devil’s Advocate enforces a pre-publish deterministic check. If zero critical conflicts remain, publish_event pauses at Needs Approval for your explicit sign-off before marking the event Approved.',
    guardrail: 'Pauses at Needs Approval before publishing',
    prompt: 'Publish the validated conference agenda and mark event approved.',
  },
] as const;

export default function OverviewPage() {
  const { plan, loading, currency, theme, missionBusy, launchAutonomousMission } = useConference();
  const navigate = useNavigate();
  const [selectedScenarioId, setSelectedScenarioId] = useState<(typeof BRIEFING_SCENARIOS)[number]['id']>('speaker_drop');

  const chartColors =
    theme === 'dark'
      ? ['#EA580C', '#14B8A6', '#F59E0B', '#22C55E', '#A8A29E']
      : ['#C2410C', '#0F766E', '#B45309', '#15803D', '#57534E'];

  const gridStroke = theme === 'dark' ? '#312B26' : '#E6DFD3';
  const axisFill = theme === 'dark' ? '#A8A29E' : '#57534E';
  const tooltipStyle =
    theme === 'dark'
      ? { backgroundColor: '#1E1B18', borderColor: '#312B26', color: '#F5F2EC', fontSize: 12 }
      : { backgroundColor: '#FFFFFF', borderColor: '#E6DFD3', color: '#1C1917', fontSize: 12 };

  if (loading || !plan) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 9 }).map((_, i) => (
            <div
              key={i}
              className="h-24 rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18]"
            />
          ))}
        </div>
      </div>
    );
  }

  const { event, tracks, speakers, rooms, sessions, budgetAllocations, budgetSummary, tasks, risks, agentMessages, registrationCategories } = plan;

  const pendingTasks = tasks.filter((t) => t.status !== 'Completed').length;
  const openRisks = risks.filter((r) => r.status === 'Open').length;
  const activeScenario = BRIEFING_SCENARIOS.find((s) => s.id === selectedScenarioId) ?? BRIEFING_SCENARIOS[0];

  const handleTestScenario = async () => {
    navigate('/app/agents');
    await launchAutonomousMission(activeScenario.prompt);
  };

  const trackChartData = tracks.map((t) => ({
    name: t.name.length > 16 ? `${t.name.slice(0, 16)}…` : t.name,
    sessions: sessions.filter((s) => s.track_id === t.id).length,
    attendees: t.expected_attendees,
  }));

  const budgetChartData = budgetAllocations.slice(0, 6).map((b) => ({
    name: b.category.length > 14 ? `${b.category.slice(0, 14)}…` : b.category,
    estimated: b.estimated_amount,
    actual: b.actual_amount,
  }));

  const roomOccupancyData = rooms.slice(0, 6).map((r) => ({
    name: r.name.length > 14 ? `${r.name.slice(0, 14)}…` : r.name,
    sessions: sessions.filter((s) => s.room_id === r.id).length,
    capacity: r.capacity,
  }));

  const taskStatusCounts = [
    { name: 'Completed', value: tasks.filter((t) => t.status === 'Completed').length },
    { name: 'In Progress', value: tasks.filter((t) => t.status === 'In Progress').length },
    { name: 'Not Started', value: tasks.filter((t) => t.status === 'Not Started').length },
    { name: 'Blocked', value: tasks.filter((t) => t.status === 'Blocked').length },
  ].filter((x) => x.value > 0);

  const totalRegCap = registrationCategories.reduce((s, r) => s + r.capacity, 0);
  const totalRegCount = registrationCategories.reduce((s, r) => s + r.registered_count, 0);

  const kpis = [
    { label: 'Expected Attendees', value: event.expected_attendees.toLocaleString(), sub: `${totalRegCount}/${totalRegCap} registered`, icon: Users, accent: 'text-[#C2410C] dark:text-[#EA580C]' },
    { label: 'Total Speakers', value: String(speakers.length), sub: `${speakers.filter((s) => s.confirmation_status === 'Confirmed').length} confirmed`, icon: Mic2, accent: 'text-[#0F766E] dark:text-[#14B8A6]' },
    { label: 'Total Sessions', value: String(sessions.length), sub: `${plan.workshops.length} workshops`, icon: CalendarDays, accent: 'text-[#C2410C] dark:text-[#EA580C]' },
    { label: 'Session Tracks', value: String(tracks.length), sub: 'Parallel tracks', icon: Layers, accent: 'text-[#0F766E] dark:text-[#14B8A6]' },
    { label: 'Allocated Rooms', value: String(rooms.length), sub: `${event.venue_capacity.toLocaleString()} venue cap`, icon: DoorOpen, accent: 'text-[#57534E] dark:text-[#A8A29E]' },
    { label: 'Total Budget', value: formatCurrency(budgetSummary.totalBudget, currency), sub: event.currency, icon: Wallet, accent: 'text-[#15803D] dark:text-[#22C55E]' },
    { label: 'Allocated Budget', value: formatCurrency(budgetSummary.allocatedBudget, currency), sub: `${budgetSummary.utilizationPercent}% utilized`, icon: Wallet, accent: 'text-[#0F766E] dark:text-[#14B8A6]' },
    { label: 'Pending Tasks', value: String(pendingTasks), sub: `${tasks.length} total tasks`, icon: CheckCircle2, accent: 'text-[#B45309] dark:text-[#F59E0B]' },
    { label: 'Open Risks', value: String(openRisks), sub: `${risks.length} logged audits`, icon: AlertTriangle, accent: openRisks > 0 ? 'text-[#B45309] dark:text-[#F59E0B]' : 'text-[#15803D] dark:text-[#22C55E]' },
  ];

  return (
    <div className="space-y-6">
      {/* Event Executive Banner */}
      <div className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-[#0F766E] dark:text-[#14B8A6]">
            {event.is_demo ? 'Demo Blueprint' : 'Active Event'} · {event.category} · {getDaysCountdown(event.start_date)}
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight">{event.name}</h1>
          <p className="text-sm text-[#57534E] dark:text-[#A8A29E] max-w-2xl">{event.description}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/app/agents')}
            className="inline-flex items-center gap-2 rounded-lg bg-[#C2410C] dark:bg-[#EA580C] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#9A3412] dark:hover:bg-[#C2410C] transition-colors whitespace-nowrap"
          >
            <Play className="h-3.5 w-3.5" />
            Open Agent Console
          </button>
          <button
            type="button"
            onClick={() => navigate('/app/schedule')}
            className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] px-4 py-2.5 text-xs font-semibold hover:border-[#C2410C] dark:hover:border-[#EA580C] transition-colors whitespace-nowrap"
          >
            Inspect Schedule
          </button>
        </div>
      </div>

      {/* Interactive Operational Briefing: What Problem It Solves & How It Works */}
      <div className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-[#F4EFE6] dark:bg-[#191614] p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-[#C2410C] dark:text-[#EA580C]">
              System Guide · What Problem It Solves & How It Works
            </div>
            <h2 className="mt-1 font-display text-xl font-bold tracking-tight">
              Interactive Operations Briefing
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-1">
            {BRIEFING_SCENARIOS.map((sc) => {
              const active = sc.id === activeScenario.id;
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => setSelectedScenarioId(sc.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#1C1917] dark:bg-[#EA580C] text-[#FBF9F5] dark:text-white'
                      : 'text-[#57534E] dark:text-[#A8A29E] hover:text-[#1C1917] dark:hover:text-[#F5F2EC]'
                  }`}
                >
                  {sc.tabLabel}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-4 rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-4 space-y-2">
            <div className="text-xs font-semibold text-[#B91C1C] dark:text-[#EF4444]">
              01. The Real-World Problem
            </div>
            <p className="text-sm leading-relaxed text-[#57534E] dark:text-[#A8A29E]">{activeScenario.problem}</p>
          </div>

          <div className="lg:col-span-5 rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-4 space-y-2">
            <div className="text-xs font-semibold text-[#0F766E] dark:text-[#14B8A6]">
              02. How Mastermind · Workhorse · Devil&apos;s Advocate Solve It
            </div>
            <p className="text-sm leading-relaxed text-[#57534E] dark:text-[#A8A29E]">{activeScenario.howItWorks}</p>
          </div>

          <div className="lg:col-span-3 rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-4 flex flex-col justify-between space-y-3">
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#C2410C] dark:text-[#EA580C]">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                Execution Policy
              </div>
              <div className="text-xs text-[#57534E] dark:text-[#A8A29E]">{activeScenario.guardrail}</div>
            </div>
            <button
              type="button"
              disabled={missionBusy}
              onClick={() => void handleTestScenario()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#C2410C] dark:bg-[#EA580C] px-3 py-2 text-xs font-semibold text-white hover:bg-[#9A3412] dark:hover:bg-[#C2410C] disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              Test Scenario Live
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* 9 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-4 flex items-center justify-between"
            >
              <div>
                <div className="text-xs font-medium text-[#57534E] dark:text-[#A8A29E]">{kpi.label}</div>
                <div className="mt-1 font-mono-num text-2xl font-bold">{kpi.value}</div>
                <div className="mt-0.5 text-xs text-[#57534E] dark:text-[#A8A29E]">{kpi.sub}</div>
              </div>
              <Icon className={`h-5 w-5 shrink-0 ${kpi.accent}`} />
            </div>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-base font-semibold">Budget Allocation vs Actual Spend</h2>
              <p className="text-xs text-[#57534E] dark:text-[#A8A29E]">
                Remaining: <span className="font-mono-num">{formatCurrency(budgetSummary.remainingBudget, currency)}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/app/budget')}
              className="text-xs font-semibold text-[#C2410C] dark:text-[#EA580C] hover:underline"
            >
              Open Planner
            </button>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={budgetChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} opacity={0.75} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: axisFill }} />
                <YAxis tick={{ fontSize: 11, fill: axisFill }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="estimated" name="Estimated" fill={chartColors[0]} radius={[4, 4, 0, 0]} />
                <Bar dataKey="actual" name="Actual" fill={chartColors[1]} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-base font-semibold">Track-Wise Session Distribution</h2>
              <p className="text-xs text-[#57534E] dark:text-[#A8A29E]">Sessions and target attendance per track</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/app/tracks')}
              className="text-xs font-semibold text-[#C2410C] dark:text-[#EA580C] hover:underline"
            >
              Manage Tracks
            </button>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trackChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} opacity={0.75} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: axisFill }} />
                <YAxis tick={{ fontSize: 11, fill: axisFill }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="sessions" name="Sessions" fill={chartColors[1]} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Room Occupancy, Task Completion & Agent Collaboration Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold">Room Occupancy</h2>
            <button
              type="button"
              onClick={() => navigate('/app/rooms')}
              className="text-xs font-semibold text-[#C2410C] dark:text-[#EA580C] hover:underline"
            >
              All Rooms
            </button>
          </div>
          <div className="space-y-3">
            {roomOccupancyData.map((r) => (
              <div key={r.name} className="flex items-center justify-between text-xs border-b border-[#E6DFD3] dark:border-[#312B26] pb-2 last:border-0">
                <div>
                  <div className="font-medium">{r.name}</div>
                  <div className="text-[#57534E] dark:text-[#A8A29E]">Max capacity {r.capacity}</div>
                </div>
                <span className="font-mono-num font-semibold text-[#0F766E] dark:text-[#14B8A6]">{r.sessions} sessions</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold">Task Completion</h2>
            <button
              type="button"
              onClick={() => navigate('/app/tasks')}
              className="text-xs font-semibold text-[#C2410C] dark:text-[#EA580C] hover:underline"
            >
              Checklist
            </button>
          </div>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={taskStatusCounts} dataKey="value" nameKey="name" innerRadius={42} outerRadius={68} paddingAngle={3}>
                  {taskStatusCounts.map((entry, idx) => (
                    <Cell key={entry.name} fill={chartColors[idx % chartColors.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap gap-4 text-xs text-[#57534E] dark:text-[#A8A29E]">
            {taskStatusCounts.map((item) => (
              <span key={item.name}>
                {item.name}: <strong className="font-mono-num text-[#1C1917] dark:text-[#F5F2EC]">{item.value}</strong>
              </span>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bot className="h-4 w-4 text-[#C2410C] dark:text-[#EA580C]" />
              <h2 className="font-display text-base font-semibold">Agent Activity</h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('/app/agents')}
              className="text-xs font-semibold text-[#C2410C] dark:text-[#EA580C] hover:underline"
            >
              Workspace
            </button>
          </div>
          <div className="space-y-3">
            {agentMessages.slice(-4).reverse().map((m) => (
              <div key={m.id} className="border-b border-[#E6DFD3] dark:border-[#312B26] pb-2.5 last:border-0 text-xs">
                <div className="flex items-center justify-between text-[#57534E] dark:text-[#A8A29E]">
                  <span className="font-semibold capitalize text-[#1C1917] dark:text-[#F5F2EC]">
                    {m.sender_agent.replace('_', ' ')} → {m.receiver_agent.replace('_', ' ')}
                  </span>
                  <span className="font-mono-num">{m.message_type}</span>
                </div>
                <p className="mt-1 text-[#57534E] dark:text-[#A8A29E] line-clamp-2">{m.message_json.summary}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Upcoming Deadlines & Session Timeline Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-5 space-y-3">
          <h2 className="font-display text-base font-semibold">Upcoming Key Deadlines</h2>
          <div className="divide-y divide-[#E6DFD3] dark:divide-[#312B26] text-xs">
            {tasks
              .filter((t) => t.status !== 'Completed')
              .slice(0, 5)
              .map((t) => (
                <div key={t.id} className="py-2.5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="font-medium truncate">{t.title}</div>
                    <div className="text-[#57534E] dark:text-[#A8A29E]">{t.department} · {t.priority}</div>
                  </div>
                  <span className="font-mono-num shrink-0">{formatDateShort(t.due_date)}</span>
                </div>
              ))}
          </div>
        </div>

        <div className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-5 space-y-3">
          <h2 className="font-display text-base font-semibold">Opening Day Schedule Snapshot</h2>
          <div className="divide-y divide-[#E6DFD3] dark:divide-[#312B26] text-xs">
            {sessions.slice(0, 5).map((s) => (
              <div key={s.id} className="py-2.5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="font-medium truncate">{s.title}</div>
                  <div className="text-[#57534E] dark:text-[#A8A29E]">{s.session_type} · {s.expected_attendees} attendees</div>
                </div>
                <span className="font-mono-num shrink-0 text-[#0F766E] dark:text-[#14B8A6]">
                  {formatTimeShort(s.start_time)}–{formatTimeShort(s.end_time)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
