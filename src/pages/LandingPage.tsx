import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Cpu,
  FileText,
  Layers,
  ShieldAlert,
  ShieldCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { DEMO_EVENT_ID, useConference } from '../context/ConferenceContext';

const WORKFLOW_STEPS = [
  {
    index: '01',
    title: 'State an Event Goal or Live Emergency',
    body: 'Enter full conference parameters in the 9-step planner or type an urgent directive in plain English—such as resolving a last-minute speaker cancellation.',
  },
  {
    index: '02',
    title: 'Live Database Inspection & Root Diagnosis',
    body: 'Before suggesting anything, the team inspects actual sessions, speaker confirmations, room capacities, tasks, and INR/USD budget balances stored in SQLite.',
  },
  {
    index: '03',
    title: 'Adaptive Planning & Adversarial Risk Audit',
    body: 'Simple lookups execute directly. Complex disruptions route through Mastermind for strategy and Devil’s Advocate to catch double-bookings, capacity breaches, and tight deadlines.',
  },
  {
    index: '04',
    title: 'Real Tool Execution With Human Guardrails',
    body: 'Workhorse updates schedules, assigns rooms, and logs tasks via validated backend tools—automatically pausing for your approval on deletes, cancellations, expenses, or publishing.',
  },
];

export default function LandingPage() {
  const navigate = useNavigate();
  const { setActiveEventId, theme, toggleTheme } = useConference();

  const handleExploreDemo = () => {
    setActiveEventId(DEMO_EVENT_ID);
    navigate('/app/overview');
  };

  const handleCreate = () => {
    navigate('/app/create');
  };

  return (
    <div className="min-h-screen bg-[#FBF9F5] dark:bg-[#141210] text-[#1C1917] dark:text-[#F5F2EC] transition-colors">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-[#E6DFD3] dark:border-[#312B26] bg-[#FBF9F5]/95 dark:bg-[#141210]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4">
          <a href="/" className="font-display text-lg font-bold tracking-tight whitespace-nowrap shrink-0">
            ConferencePilot AI
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#57534E] dark:text-[#A8A29E]">
            <a href="#problem" className="hover:text-[#1C1917] dark:hover:text-[#F5F2EC] transition-colors whitespace-nowrap shrink-0">
              Problem Solved
            </a>
            <a href="#workflow" className="hover:text-[#1C1917] dark:hover:text-[#F5F2EC] transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <a href="#agents" className="hover:text-[#1C1917] dark:hover:text-[#F5F2EC] transition-colors whitespace-nowrap shrink-0">
              Three Agents
            </a>
            <a href="#capabilities" className="hover:text-[#1C1917] dark:hover:text-[#F5F2EC] transition-colors whitespace-nowrap shrink-0">
              Capabilities
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleCreate}
              className="rounded-lg bg-[#C2410C] dark:bg-[#EA580C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9A3412] dark:hover:bg-[#C2410C] transition-colors whitespace-nowrap shrink-0"
            >
              Create Your Conference
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="mx-auto max-w-7xl px-6 pt-14 pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <div className="text-xs font-semibold tracking-wide text-[#0F766E] dark:text-[#14B8A6]">
              Autonomous Event Operations · Multi-Agent Execution · Verified Constraints
            </div>

            <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight leading-[1.08] [text-wrap:balance]">
              Run Multi-Track Conferences Without Scheduling Chaos.
            </h1>

            <p className="text-base sm:text-lg leading-relaxed text-[#57534E] dark:text-[#A8A29E] max-w-xl">
              ConferencePilot AI replaces fragile spreadsheets with three autonomous operations agents that diagnose real conflicts, execute validated schedule and budget updates, and pause for your sign-off on high-impact changes.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={handleCreate}
                className="inline-flex items-center gap-2 rounded-lg bg-[#C2410C] dark:bg-[#EA580C] px-6 py-3 text-sm font-semibold text-white hover:bg-[#9A3412] dark:hover:bg-[#C2410C] transition-colors whitespace-nowrap shrink-0"
              >
                Create Your Conference
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleExploreDemo}
                className="inline-flex items-center gap-2 rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] px-6 py-3 text-sm font-semibold hover:border-[#C2410C] dark:hover:border-[#EA580C] transition-colors whitespace-nowrap shrink-0"
              >
                Explore Demo
              </button>
              <button
                type="button"
                onClick={toggleTheme}
                className="text-xs font-medium text-[#57534E] dark:text-[#A8A29E] hover:text-[#1C1917] dark:hover:text-[#F5F2EC] underline underline-offset-4 px-2 py-2 whitespace-nowrap shrink-0"
              >
                {theme === 'dark' ? 'Switch to Warm Ivory' : 'Switch to Dark Charcoal'}
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-full min-h-[340px] overflow-hidden rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-[#1C1917]">
              <img
                src="/src/assets/images/hero_conference_summit_1796792061055.jpg"
                alt="ConferencePilot AI auditorium planning preview"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#1C1917]/95 via-[#1C1917]/30 to-transparent" />
              <div className="absolute bottom-0 left-0 right-0 p-6 text-[#FBF9F5]">
                <div className="text-xs text-[#FDBA74] font-medium">
                  Preloaded Demo · Global Technology & AI Summit 2027
                </div>
                <div className="mt-1 font-display text-lg font-semibold">
                  1,000 Attendees · 30 Speakers · 4 Tracks · 40 Sessions · ₹15,00,000 Budget
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Full-Width 4-Metric Proof Strip */}
        <div className="mt-12 grid grid-cols-2 lg:grid-cols-4 gap-6 border-t border-b border-[#E6DFD3] dark:border-[#312B26] py-6">
          <div>
            <div className="font-mono-num text-2xl font-bold text-[#C2410C] dark:text-[#EA580C]">3 Agents</div>
            <div className="mt-1 text-xs text-[#57534E] dark:text-[#A8A29E]">
              Mastermind, Workhorse & Devil&apos;s Advocate operations loop
            </div>
          </div>
          <div>
            <div className="font-mono-num text-2xl font-bold text-[#0F766E] dark:text-[#14B8A6]">16 Tools</div>
            <div className="mt-1 text-xs text-[#57534E] dark:text-[#A8A29E]">
              Validated SQLite tools executing real schedule & budget fixes
            </div>
          </div>
          <div>
            <div className="font-mono-num text-2xl font-bold text-[#15803D] dark:text-[#22C55E]">18 Rules</div>
            <div className="mt-1 text-xs text-[#57534E] dark:text-[#A8A29E]">
              Deterministic speaker, room, capacity & budget checks
            </div>
          </div>
          <div>
            <div className="font-mono-num text-2xl font-bold text-[#B45309] dark:text-[#F59E0B]">Approval Gate</div>
            <div className="mt-1 text-xs text-[#57534E] dark:text-[#A8A29E]">
              Pauses before deletes, cancellations, expenses, or publishing
            </div>
          </div>
        </div>
      </section>

      {/* What Problem It Solves */}
      <section id="problem" className="border-t border-[#E6DFD3] dark:border-[#312B26] bg-[#F4EFE6] dark:bg-[#191614] py-20">
        <div className="mx-auto max-w-7xl px-6 space-y-10">
          <div className="max-w-2xl">
            <div className="text-xs font-semibold tracking-wide text-[#C2410C] dark:text-[#EA580C]">
              The Problem It Solves
            </div>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight [text-wrap:balance]">
              Why conference logistics break down—and how autonomous verification stops it
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[#57534E] dark:text-[#A8A29E]">
              Organizing a multi-track summit requires coordinating dozens of interdependent constraints across speakers, rooms, tracks, attendees, and finances. Manual tools fail silently until event morning.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-[#E6DFD3] dark:border-[#312B26] pb-3">
                <h3 className="font-display text-lg font-semibold">Without ConferencePilot AI</h3>
                <span className="font-mono-num text-xs font-semibold text-[#B91C1C] dark:text-[#EF4444]">Manual Risk</span>
              </div>
              <ul className="space-y-3 text-sm text-[#57534E] dark:text-[#A8A29E]">
                <li>
                  <strong className="text-[#1C1917] dark:text-[#F5F2EC]">Silent double-bookings:</strong> A keynote speaker gets booked into a simultaneous workshop or panel across disconnected spreadsheets.
                </li>
                <li>
                  <strong className="text-[#1C1917] dark:text-[#F5F2EC]">Last-minute disruption paralysis:</strong> When a speaker cancels 24 hours out, teams scramble across emails trying to find an unconflicted replacement and room.
                </li>
                <li>
                  <strong className="text-[#1C1917] dark:text-[#F5F2EC]">Room capacity overflows:</strong> Popular sessions get assigned to 60-seat breakout rooms while 250 attendees register.
                </li>
                <li>
                  <strong className="text-[#1C1917] dark:text-[#F5F2EC]">Passive chatbot suggestions:</strong> Standard AI assistants only write advice—leaving you to perform every calendar edit and budget recalculation yourself.
                </li>
              </ul>
            </div>

            <div className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-[#E6DFD3] dark:border-[#312B26] pb-3">
                <h3 className="font-display text-lg font-semibold">With ConferencePilot AI</h3>
                <span className="font-mono-num text-xs font-semibold text-[#15803D] dark:text-[#22C55E]">Verified Execution</span>
              </div>
              <ul className="space-y-3 text-sm text-[#57534E] dark:text-[#A8A29E]">
                <li>
                  <strong className="text-[#1C1917] dark:text-[#F5F2EC]">Inspects real data first:</strong> Every objective reads live SQLite session intervals, room capacities, speaker availability, and remaining budget.
                </li>
                <li>
                  <strong className="text-[#1C1917] dark:text-[#F5F2EC]">Performs actual backend work:</strong> Workhorse reassigns speakers, fixes room overlaps, updates schedules, and creates critical team tasks directly.
                </li>
                <li>
                  <strong className="text-[#1C1917] dark:text-[#F5F2EC]">Adversarial self-correction:</strong> Devil&apos;s Advocate blocks invalid plans before execution and re-verifies zero conflicts afterward.
                </li>
                <li>
                  <strong className="text-[#1C1917] dark:text-[#F5F2EC]">Human control where it matters:</strong> Safe fixes run autonomously; deletions, cancellations, expenses, and publishing pause for your explicit approval.
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works Step-by-Step + Three Agents */}
      <section id="workflow" className="border-t border-[#E6DFD3] dark:border-[#312B26] py-20">
        <div className="mx-auto max-w-7xl px-6 space-y-16">
          <div>
            <div className="max-w-2xl">
              <div className="text-xs font-semibold tracking-wide text-[#0F766E] dark:text-[#14B8A6]">
                How It Works
              </div>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight [text-wrap:balance]">
                From natural-language objective to verified database changes in four stages
              </h2>
            </div>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {WORKFLOW_STEPS.map((step) => (
                <div
                  key={step.index}
                  className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-6 space-y-3"
                >
                  <div className="font-mono-num text-xs font-bold text-[#C2410C] dark:text-[#EA580C]">
                    Step {step.index}
                  </div>
                  <h3 className="font-display text-lg font-semibold leading-snug">{step.title}</h3>
                  <p className="text-sm leading-relaxed text-[#57534E] dark:text-[#A8A29E]">{step.body}</p>
                </div>
              ))}
            </div>
          </div>

          <div id="agents" className="border-t border-[#E6DFD3] dark:border-[#312B26] pt-14">
            <div className="max-w-2xl">
              <h2 className="font-display text-3xl font-bold tracking-tight [text-wrap:balance]">
                Three specialized agents acting as your operations team
              </h2>
              <p className="mt-3 text-sm sm:text-base text-[#57534E] dark:text-[#A8A29E]">
                Adaptive orchestration skips heavy multi-agent loops on quick lookups while engaging all three agents whenever complex schedule or financial constraints interact.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-display text-lg font-semibold">01. Mastermind</span>
                  <Cpu className="h-5 w-5 text-[#C2410C] dark:text-[#EA580C]" />
                </div>
                <div className="text-xs font-medium text-[#57534E] dark:text-[#A8A29E]">Strategy & Decision Agent</div>
                <p className="text-sm leading-relaxed text-[#57534E] dark:text-[#A8A29E]">
                  Diagnoses the root operational problem from live data, breaks complex directives into tool calls, checks dependencies, and routes simple vs. complex paths.
                </p>
              </div>

              <div className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-display text-lg font-semibold">02. Workhorse</span>
                  <Calendar className="h-5 w-5 text-[#0F766E] dark:text-[#14B8A6]" />
                </div>
                <div className="text-xs font-medium text-[#57534E] dark:text-[#A8A29E]">Autonomous Tool Execution Agent</div>
                <p className="text-sm leading-relaxed text-[#57534E] dark:text-[#A8A29E]">
                  Executes validated SQLite tools to create sessions, reassign speakers and rooms, resolve timetable overlaps, manage registrations, and log departmental tasks.
                </p>
              </div>

              <div className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-display text-lg font-semibold">03. Devil&apos;s Advocate</span>
                  <ShieldAlert className="h-5 w-5 text-[#B45309] dark:text-[#F59E0B]" />
                </div>
                <div className="text-xs font-medium text-[#57534E] dark:text-[#A8A29E]">Independent Audit & Verification Agent</div>
                <p className="text-sm leading-relaxed text-[#57534E] dark:text-[#A8A29E]">
                  Reviews proposed tool plans for deadline and capacity hazards before execution, enforces human approval gates, and audits the final database state afterward.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities Asymmetric Bento Grid */}
      <section id="capabilities" className="border-t border-[#E6DFD3] dark:border-[#312B26] bg-[#F4EFE6] dark:bg-[#191614] py-20">
        <div className="mx-auto max-w-7xl px-6">
          <div className="max-w-2xl">
            <h2 className="font-display text-3xl font-bold tracking-tight [text-wrap:balance]">
              Fourteen connected modules backed by deterministic math
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[#57534E] dark:text-[#A8A29E]">
              Every schedule edit, room change, attendee registration, and rupee or dollar expense is immediately verified against conference rules.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="md:col-span-2 rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-6 flex flex-col justify-between space-y-4">
              <div className="flex items-center gap-3">
                <Layers className="h-5 w-5 text-[#C2410C] dark:text-[#EA580C]" />
                <h3 className="font-display text-lg font-semibold">Header Command Bar & Live Conflict Recovery</h3>
              </div>
              <p className="text-sm text-[#57534E] dark:text-[#A8A29E]">
                Issue natural-language operational commands from any screen via the persistent header bar. Follow real-time mission stages from Thinking and Planning through Reviewing, Executing, and Verifying—with transparent tool audit logs.
              </p>
              <div className="grid grid-cols-3 gap-4 pt-3 border-t border-[#E6DFD3] dark:border-[#312B26] text-xs">
                <div>
                  <span className="font-mono-num font-semibold block">Zero Overlaps</span>
                  <span className="text-[#57534E] dark:text-[#A8A29E]">Speakers & exclusive rooms</span>
                </div>
                <div>
                  <span className="font-mono-num font-semibold block">Human Guardrails</span>
                  <span className="text-[#57534E] dark:text-[#A8A29E]">Pause on high-risk actions</span>
                </div>
                <div>
                  <span className="font-mono-num font-semibold block">Revision Trail</span>
                  <span className="text-[#57534E] dark:text-[#A8A29E]">Verified SQLite audit logs</span>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-6 space-y-4">
              <div className="flex items-center gap-3">
                <Wallet className="h-5 w-5 text-[#15803D] dark:text-[#22C55E]" />
                <h3 className="font-display text-lg font-semibold">Deterministic Budget Engine</h3>
              </div>
              <p className="text-sm text-[#57534E] dark:text-[#A8A29E]">
                Backend arithmetic enforces non-negative bounds, tracks contingency reserves and actual expenses, and locks financial mutations behind organizer sign-off in INR or USD.
              </p>
            </div>

            <div className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-6 space-y-4">
              <div className="flex items-center gap-3">
                <Users className="h-5 w-5 text-[#0F766E] dark:text-[#14B8A6]" />
                <h3 className="font-display text-lg font-semibold">Speaker & Attendee Operations</h3>
              </div>
              <p className="text-sm text-[#57534E] dark:text-[#A8A29E]">
                Manage speaker rosters without AI guessing confirmations, import or export CSV datasets, track VIP/General/Student quotas, and run check-ins.
              </p>
            </div>

            <div
              id="preview"
              className="md:col-span-2 rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6"
            >
              <div className="space-y-2 max-w-lg">
                <div className="flex items-center gap-2">
                  <FileText className="h-5 w-5 text-[#C2410C] dark:text-[#EA580C]" />
                  <h3 className="font-display text-lg font-semibold">Inspect the Complete Summit Blueprint Now</h3>
                </div>
                <p className="text-sm text-[#57534E] dark:text-[#A8A29E]">
                  Explore 40 preloaded sessions, 30 speakers, 8 rooms, 6 workshops, 10 exportable PDF reports, and live autonomous mission execution—no login required.
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={handleExploreDemo}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#1C1917] dark:bg-[#EA580C] px-5 py-2.5 text-sm font-semibold text-[#FBF9F5] dark:text-white hover:opacity-90 transition-opacity whitespace-nowrap"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Launch Demo Workspace
                </button>
              </div>
            </div>
          </div>

          <div className="mt-8 flex items-center gap-2 text-xs text-[#57534E] dark:text-[#A8A29E]">
            <ShieldCheck className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6] shrink-0" />
            <span>
              All LLM provider keys remain strictly in server environment variables with full deterministic fallback when offline.
            </span>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-[#E6DFD3] dark:border-[#312B26] py-8">
        <div className="mx-auto flex max-w-7xl flex-col sm:flex-row items-center justify-between gap-4 px-6 text-xs text-[#57534E] dark:text-[#A8A29E]">
          <span>ConferencePilot AI — Corporate Event Intelligence & Autonomous Conference Operations</span>
          <div className="flex items-center gap-6">
            <button type="button" onClick={handleExploreDemo} className="hover:underline">
              Explore Demo
            </button>
            <button type="button" onClick={handleCreate} className="hover:underline">
              Create Conference
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
