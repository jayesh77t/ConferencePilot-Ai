import {
  AlertTriangle,
  Bot,
  CalendarDays,
  CheckSquare,
  Download,
  DoorOpen,
  FileSpreadsheet,
  LayoutDashboard,
  Layers,
  Menu,
  Mic2,
  Moon,
  PlusCircle,
  Send,
  Settings,
  Sun,
  Users,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useConference } from '../context/ConferenceContext';
import { formatDateRange } from '../utils/format';

const NAV_ITEMS = [
  { to: '/app/overview', label: 'Overview', icon: LayoutDashboard },
  { to: '/app/create', label: 'Create Conference', icon: PlusCircle },
  { to: '/app/agents', label: 'AI Agent Workspace', icon: Bot },
  { to: '/app/schedule', label: 'Conference Schedule', icon: CalendarDays },
  { to: '/app/tracks', label: 'Session Tracks', icon: Layers },
  { to: '/app/speakers', label: 'Speaker Management', icon: Mic2 },
  { to: '/app/rooms', label: 'Room & Venue', icon: DoorOpen },
  { to: '/app/registration', label: 'Registration & Attendees', icon: Users },
  { to: '/app/workshops', label: 'Workshop Management', icon: Wrench },
  { to: '/app/budget', label: 'Budget Planner', icon: Wallet },
  { to: '/app/tasks', label: 'Task Manager', icon: CheckSquare },
  { to: '/app/risks', label: 'Risk & Validation', icon: AlertTriangle },
  { to: '/app/reports', label: 'Reports & Exports', icon: FileSpreadsheet },
  { to: '/app/settings', label: 'Settings', icon: Settings },
];

export default function WorkspaceLayout() {
  const {
    events,
    activeEventId,
    setActiveEventId,
    plan,
    missions,
    missionBusy,
    launchAutonomousMission,
    theme,
    toggleTheme,
    toasts,
    dismissToast,
  } = useConference();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [commandInput, setCommandInput] = useState('');
  const navigate = useNavigate();

  const ev = plan?.event;
  const validationDecision = plan?.validation.decision ?? ev?.validation_status ?? 'PENDING';
  const pendingApprovalCount = missions.filter((m) => m.status === 'Needs Approval').length;

  const statusLabel =
    validationDecision === 'APPROVED'
      ? 'Validated'
      : validationDecision === 'APPROVED_WITH_WARNINGS'
      ? 'Approved with warnings'
      : validationDecision === 'REJECTED_NEEDS_REVISION'
      ? 'Needs revision'
      : 'Pending validation';

  const statusColor =
    validationDecision === 'APPROVED'
      ? 'text-[#22C55E]'
      : validationDecision === 'APPROVED_WITH_WARNINGS'
      ? 'text-[#F59E0B]'
      : validationDecision === 'REJECTED_NEEDS_REVISION'
      ? 'text-[#EF4444]'
      : 'text-[#A8A29E]';

  const handleQuickObjectiveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commandInput.trim() || missionBusy) return;
    const objective = commandInput.trim();
    setCommandInput('');
    navigate('/app/agents');
    await launchAutonomousMission(objective);
  };

  const SidebarContent = () => (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex items-center justify-between px-4 py-4 border-b border-[#E6DFD3] dark:border-[#312B26]">
          <Link to="/" className="font-display text-base font-bold tracking-tight whitespace-nowrap">
            ConferencePilot AI
          </Link>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="lg:hidden rounded-md p-1.5 hover:bg-black/5 dark:hover:bg-white/5"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="px-3 py-3 space-y-0.5 overflow-y-auto max-h-[calc(100vh-140px)]" aria-label="Workspace navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileNavOpen(false)}
                className={({ isActive }) =>
                  `flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[#C2410C] text-white'
                      : 'text-[#57534E] dark:text-[#A8A29E] hover:bg-black/5 dark:hover:bg-white/5 hover:text-[#1C1917] dark:hover:text-[#FBF9F5]'
                  }`
                }
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.to === '/app/agents' && pendingApprovalCount > 0 && (
                  <span className="font-mono-num text-[11px] font-bold text-[#F59E0B] shrink-0">
                    {pendingApprovalCount}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-[#E6DFD3] dark:border-[#312B26] p-3">
        <button
          type="button"
          onClick={toggleTheme}
          className="flex w-full items-center justify-between rounded-lg border border-[#E6DFD3] dark:border-[#312B26] px-3 py-2 text-xs font-medium text-[#57534E] dark:text-[#A8A29E] hover:text-[#1C1917] dark:hover:text-[#F5F2EC] transition-colors"
        >
          <span>{theme === 'dark' ? 'Warm Charcoal Theme' : 'Warm Ivory Theme'}</span>
          {theme === 'dark' ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#FBF9F5] dark:bg-[#141210] text-[#1C1917] dark:text-[#F5F2EC]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-[#E6DFD3] dark:border-[#312B26] bg-[#F4EFE6] dark:bg-[#191614]">
        <div className="sticky top-0 h-screen">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/60" onClick={() => setMobileNavOpen(false)} />
          <aside className="relative z-10 w-64 bg-[#F4EFE6] dark:bg-[#191614] border-r border-[#E6DFD3] dark:border-[#312B26]">
            <SidebarContent />
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Navigation Bar with Quick Objective Command Bar */}
        <header className="sticky top-0 z-20 border-b border-[#E6DFD3] dark:border-[#312B26] bg-[#FBF9F5]/95 dark:bg-[#141210]/95 backdrop-blur-md">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="lg:hidden rounded-lg border border-[#E6DFD3] dark:border-[#312B26] p-2 shrink-0"
                aria-label="Open menu"
              >
                <Menu className="h-4 w-4" />
              </button>

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <label htmlFor="active-event-select" className="sr-only">
                    Active Conference
                  </label>
                  <select
                    id="active-event-select"
                    value={activeEventId}
                    onChange={(e) => setActiveEventId(e.target.value)}
                    className="max-w-[220px] xl:max-w-[260px] truncate rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] px-3 py-1.5 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#C2410C]"
                  >
                    {events.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name} {item.is_demo ? '(Demo)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
                {ev && (
                  <div className="mt-1 hidden xl:flex items-center gap-2 text-xs text-[#57534E] dark:text-[#A8A29E] whitespace-nowrap">
                    <span>{ev.organization}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDateRange(ev.start_date, ev.end_date)}</span>
                    <span aria-hidden="true">·</span>
                    <span className={`font-medium ${statusColor}`}>{statusLabel}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Persistent Quick Objective Command Bar */}
            <form
              onSubmit={handleQuickObjectiveSubmit}
              className="order-3 md:order-2 flex w-full md:w-auto md:flex-1 md:max-w-lg items-center gap-2"
            >
              <div className="relative flex-1 min-w-0">
                <Bot className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#EA580C]" />
                <input
                  type="text"
                  value={commandInput}
                  onChange={(e) => setCommandInput(e.target.value)}
                  disabled={missionBusy}
                  placeholder="Give agents an objective (e.g. Fix speaker cancellation)..."
                  aria-label="Quick Agent Objective Command Bar"
                  className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#C2410C]"
                />
              </div>
              <button
                type="submit"
                disabled={missionBusy || !commandInput.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#EA580C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#C2410C] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Send className="h-3.5 w-3.5" />
                {missionBusy ? 'Running...' : 'Execute'}
              </button>
            </form>

            <div className="order-2 md:order-3 flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => navigate('/app/agents')}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] px-3 py-1.5 text-xs font-medium hover:border-[#C2410C] transition-colors whitespace-nowrap shrink-0"
              >
                <Bot className="h-3.5 w-3.5 text-[#0F766E]" />
                Agents{pendingApprovalCount > 0 ? ` (${pendingApprovalCount})` : ''}
              </button>
              <button
                type="button"
                onClick={() => navigate('/app/reports')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#C2410C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#9A3412] transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                Export Report
              </button>
            </div>
          </div>
        </header>

        {/* Viewport */}
        <main className="flex-1 p-4 sm:p-6">
          <div className="mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Toast Stack */}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm">
          {toasts.map((t) => (
            <div
              key={t.id}
              className="flex items-center justify-between gap-3 rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] px-4 py-3 text-sm shadow-lg"
            >
              <span
                className={
                  t.tone === 'error'
                    ? 'text-[#B91C1C] dark:text-[#EF4444]'
                    : t.tone === 'warning'
                    ? 'text-[#B45309] dark:text-[#F59E0B]'
                    : t.tone === 'success'
                    ? 'text-[#15803D] dark:text-[#22C55E]'
                    : ''
                }
              >
                {t.title}
              </span>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                className="text-xs text-[#57534E] dark:text-[#A8A29E] hover:text-[#1C1917] dark:hover:text-[#F5F2EC]"
                aria-label="Dismiss notification"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
