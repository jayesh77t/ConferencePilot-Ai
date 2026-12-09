import { Check, Download, Globe, Search, UserPlus, X } from 'lucide-react';
import { useState } from 'react';
import { useConference } from '../context/ConferenceContext';
import { api } from '../services/api';
import type { Attendee } from '../shared/types';

const ALL_CATEGORIES: Attendee['category'][] = [
  'General',
  'VIP',
  'Student',
  'Speaker',
  'Sponsor',
  'Media',
  'Staff',
];

export default function RegistrationPage() {
  const { plan, activeEventId, refreshPlan, notify } = useConference();
  const [tab, setTab] = useState<'roster' | 'public'>('roster');
  const [recordFilter, setRecordFilter] = useState<'all' | 'live' | 'demo'>('all');
  const [categoryFilter, setCategoryFilter] = useState<Attendee['category'] | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [form, setForm] = useState({
    name: '',
    email: '',
    category: 'General' as Attendee['category'],
    ticket_type: 'Standard 2-Day Pass',
  });

  if (!plan) return null;

  const liveCount = plan.attendees.filter((a) => !a.is_demo).length;
  const demoCount = plan.attendees.filter((a) => a.is_demo).length;
  const totalRegistered = plan.registrationCategories.reduce((sum, rc) => sum + rc.registered_count, 0);
  const totalCapacity = plan.registrationCategories.reduce((sum, rc) => sum + rc.capacity, 0);

  const rosterCountsByCategory = plan.attendees.reduce<Record<string, { total: number; checkedIn: number }>>(
    (acc, attendee) => {
      const bucket = acc[attendee.category] ?? { total: 0, checkedIn: 0 };
      bucket.total += 1;
      if (attendee.check_in_status === 'Checked In') {
        bucket.checkedIn += 1;
      }
      acc[attendee.category] = bucket;
      return acc;
    },
    {}
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleAttendees = plan.attendees.filter((a) => {
    if (recordFilter === 'live' && a.is_demo) return false;
    if (recordFilter === 'demo' && !a.is_demo) return false;
    if (categoryFilter !== 'all' && a.category !== categoryFilter) return false;
    if (
      normalizedQuery &&
      !a.name.toLowerCase().includes(normalizedQuery) &&
      !a.email.toLowerCase().includes(normalizedQuery) &&
      !a.ticket_type.toLowerCase().includes(normalizedQuery)
    ) {
      return false;
    }
    return true;
  });

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createAttendee(activeEventId, {
        ...form,
        is_demo: false,
      });
      setForm({ name: '', email: '', category: 'General', ticket_type: 'Standard 2-Day Pass' });
      await refreshPlan();
      notify('Live attendee registered!', 'success');
      setRecordFilter('all');
      setCategoryFilter('all');
      setTab('roster');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Registration failed', 'error');
    }
  };

  const handleToggleCheckIn = async (att: Attendee) => {
    try {
      const next = att.check_in_status === 'Checked In' ? 'Not Checked In' : 'Checked In';
      await api.updateAttendee(att.id, { check_in_status: next });
      await refreshPlan();
      notify(`${att.name} marked ${next}.`, 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Check-in update failed', 'error');
    }
  };

  const handleStatusChange = async (att: Attendee, nextStatus: Attendee['registration_status']) => {
    if (att.registration_status === nextStatus) return;
    try {
      await api.updateAttendee(att.id, { registration_status: nextStatus });
      await refreshPlan();
      notify(`${att.name} status updated to ${nextStatus}.`, 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Status update failed', 'error');
    }
  };

  const hasActiveFilters = recordFilter !== 'all' || categoryFilter !== 'all' || normalizedQuery.length > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Registration & Attendees</h1>
          <p className="text-sm text-[#57534E] dark:text-[#A8A29E]">
            Total registered: <span className="font-mono-num font-semibold text-[#1C1917] dark:text-[#F5F2EC]">{totalRegistered}</span> / <span className="font-mono-num font-semibold">{totalCapacity}</span>
            {' · '}Live records: <span className="font-mono-num font-semibold">{liveCount}</span>
            {' · '}Sample roster records: <span className="font-mono-num font-semibold">{demoCount}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg bg-[#F4EFE6] dark:bg-[#1E1B18] p-1 border border-[#E6DFD3] dark:border-[#312B26]">
            <button
              type="button"
              onClick={() => setTab('roster')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                tab === 'roster' ? 'bg-[#C2410C] text-white' : 'text-[#57534E] dark:text-[#A8A29E] hover:text-[#1C1917] dark:hover:text-[#F5F2EC]'
              }`}
            >
              Attendee Roster
            </button>
            <button
              type="button"
              onClick={() => setTab('public')}
              className={`inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                tab === 'public' ? 'bg-[#C2410C] text-white' : 'text-[#57534E] dark:text-[#A8A29E] hover:text-[#1C1917] dark:hover:text-[#F5F2EC]'
              }`}
            >
              <Globe className="h-3.5 w-3.5" /> Public Registration Form
            </button>
          </div>
          <a
            href={`/api/events/${activeEventId}/export/attendees.csv`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 hover:border-[#C2410C] dark:hover:border-[#EA580C] transition-colors"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </a>
        </div>
      </div>

      {/* Seven Registration Category Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {plan.registrationCategories.map((rc) => {
          const pct = Math.min(100, Math.round((rc.registered_count / Math.max(1, rc.capacity)) * 100));
          const rosterStats = rosterCountsByCategory[rc.category_name] ?? { total: 0, checkedIn: 0 };
          const isSelected = categoryFilter === rc.category_name;
          return (
            <button
              key={rc.id}
              type="button"
              onClick={() => {
                setTab('roster');
                setCategoryFilter(isSelected ? 'all' : rc.category_name);
              }}
              aria-pressed={isSelected}
              className={`text-left rounded-xl border p-3 space-y-1.5 transition-colors ${
                isSelected
                  ? 'border-[#C2410C] dark:border-[#EA580C] bg-[#F4EFE6] dark:bg-[#191614]'
                  : 'border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] hover:border-[#C2410C]/60 dark:hover:border-[#EA580C]/60'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-semibold truncate">{rc.category_name}</span>
                <span className="font-mono-num text-[11px] text-[#57534E] dark:text-[#A8A29E]">{pct}%</span>
              </div>
              <div className="font-mono-num text-base font-bold">
                {rc.registered_count} / {rc.capacity}
              </div>
              <div className="h-1.5 w-full rounded bg-[#E6DFD3] dark:bg-[#312B26] overflow-hidden">
                <div className="h-full bg-[#C2410C] dark:bg-[#EA580C]" style={{ width: `${pct}%` }} />
              </div>
              <div className="text-[11px] text-[#57534E] dark:text-[#A8A29E] font-mono-num truncate">
                {rosterStats.total} roster · Waitlist {rc.waitlist_limit}
              </div>
            </button>
          );
        })}
      </div>

      {tab === 'public' ? (
        <div className="mx-auto max-w-xl rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-6 space-y-4">
          <div className="text-xs text-[#0F766E] dark:text-[#14B8A6] font-medium">Public Registration Preview · {plan.event.name}</div>
          <h2 className="font-display text-xl font-bold">Register Your Delegate Pass</h2>
          <p className="text-xs text-[#57534E] dark:text-[#A8A29E]">
            Submissions made here create verified live attendee records and automatically increment the matching tier capacity counter.
          </p>
          <form onSubmit={handleRegister} className="space-y-3 text-xs">
            <label className="block space-y-1">
              <span>Full Name</span>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span>Work Email</span>
              <input
                required
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm"
              />
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span>Category</span>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value as Attendee['category'] })}
                  className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#191614] px-3 py-2 text-sm"
                >
                  {ALL_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span>Ticket Type</span>
                <input
                  value={form.ticket_type}
                  onChange={(e) => setForm({ ...form, ticket_type: e.target.value })}
                  className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm"
                />
              </label>
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] px-5 py-2.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors"
            >
              <UserPlus className="h-4 w-4" /> Complete Registration
            </button>
          </form>
        </div>
      ) : (
        <div className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 border-b border-[#E6DFD3] dark:border-[#312B26]">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 rounded-lg bg-[#F4EFE6] dark:bg-[#191614] p-1">
                {(['all', 'live', 'demo'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setRecordFilter(f)}
                    className={`rounded-md px-3 py-1 text-xs font-medium capitalize whitespace-nowrap shrink-0 transition-colors ${
                      recordFilter === f ? 'bg-[#C2410C] text-white' : 'text-[#57534E] dark:text-[#A8A29E] hover:text-[#1C1917] dark:hover:text-[#F5F2EC]'
                    }`}
                  >
                    {f} Records
                  </button>
                ))}
              </div>

              {categoryFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setCategoryFilter('all')}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-[#F4EFE6] dark:bg-[#191614] px-2.5 py-1.5 text-xs font-medium text-[#1C1917] dark:text-[#F5F2EC] whitespace-nowrap shrink-0"
                >
                  <span>Tier: {categoryFilter}</span>
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="relative block">
                <Search className="pointer-events-none h-3.5 w-3.5 text-[#57534E] dark:text-[#A8A29E] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search attendee or ticket..."
                  aria-label="Search attendees"
                  className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent pl-8 pr-3 py-1.5 text-xs w-52 focus:outline-none focus:border-[#C2410C] dark:focus:border-[#EA580C]"
                />
              </label>

              <button
                type="button"
                onClick={() => setTab('public')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors"
              >
                <UserPlus className="h-3.5 w-3.5" /> Register Attendee
              </button>
            </div>
          </div>

          {visibleAttendees.length === 0 ? (
            <div className="px-6 py-12 text-center space-y-3">
              <div className="text-sm font-semibold text-[#1C1917] dark:text-[#F5F2EC]">
                {recordFilter === 'live' && liveCount === 0
                  ? 'No live attendee registrations yet'
                  : 'No attendees match the active filters'}
              </div>
              <p className="mx-auto max-w-md text-xs text-[#57534E] dark:text-[#A8A29E]">
                {recordFilter === 'live' && liveCount === 0
                  ? 'Demo sample delegates are visible under All Records or Demo Records. Register a live attendee to verify real-time category sync.'
                  : 'Clear your category or search filter to view all registered attendee records.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {recordFilter === 'live' && liveCount === 0 ? (
                  <button
                    type="button"
                    onClick={() => setTab('public')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors"
                  >
                    <UserPlus className="h-3.5 w-3.5" /> Register First Live Attendee
                  </button>
                ) : null}
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setRecordFilter('all');
                      setCategoryFilter('all');
                      setSearchQuery('');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DFD3] dark:border-[#312B26] px-4 py-2 text-xs font-medium whitespace-nowrap shrink-0 hover:border-[#C2410C] dark:hover:border-[#EA580C] transition-colors"
                  >
                    Reset Filters
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E6DFD3] dark:border-[#312B26] text-[#57534E] dark:text-[#A8A29E]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Attendee</th>
                    <th className="px-4 py-3 font-semibold">Category</th>
                    <th className="px-4 py-3 font-semibold">Ticket</th>
                    <th className="px-4 py-3 font-semibold">Source</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold text-right">Check-In</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6DFD3] dark:divide-[#312B26]">
                  {visibleAttendees.map((a) => (
                    <tr key={a.id} className="hover:bg-black/5 dark:hover:bg-white/5">
                      <td className="px-4 py-3">
                        <div className="font-medium">{a.name}</div>
                        <div className="text-[#57534E] dark:text-[#A8A29E]">{a.email}</div>
                      </td>
                      <td className="px-4 py-3">{a.category}</td>
                      <td className="px-4 py-3">{a.ticket_type}</td>
                      <td className="px-4 py-3 font-mono-num">{a.is_demo ? 'Demo Sample' : 'Live Record'}</td>
                      <td className="px-4 py-3">
                        <select
                          aria-label={`Registration status for ${a.name}`}
                          value={a.registration_status}
                          onChange={(e) => handleStatusChange(a, e.target.value as Attendee['registration_status'])}
                          className={`rounded-md border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#191614] px-2 py-1 text-xs font-medium ${
                            a.registration_status === 'Confirmed'
                              ? 'text-[#15803D] dark:text-[#22C55E]'
                              : a.registration_status === 'Waitlisted'
                                ? 'text-[#B45309] dark:text-[#F59E0B]'
                                : 'text-[#DC2626] dark:text-[#F87171]'
                          }`}
                        >
                          <option value="Confirmed">Confirmed</option>
                          <option value="Waitlisted">Waitlisted</option>
                          <option value="Cancelled">Cancelled</option>
                        </select>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleToggleCheckIn(a)}
                          className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                            a.check_in_status === 'Checked In'
                              ? 'border-[#15803D]/40 dark:border-[#22C55E]/40 text-[#15803D] dark:text-[#22C55E]'
                              : 'border-[#E6DFD3] dark:border-[#312B26]'
                          }`}
                        >
                          <Check className="h-3 w-3" /> {a.check_in_status}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
