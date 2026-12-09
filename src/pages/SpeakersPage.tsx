import { Download, Plus, Search, Trash2, Upload } from 'lucide-react';
import { useState } from 'react';
import { useConference } from '../context/ConferenceContext';
import { api } from '../services/api';
import type { Speaker, SpeakerConfirmationStatus } from '../shared/types';

export default function SpeakersPage() {
  const { plan, activeEventId, refreshPlan, notify } = useConference();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    name: '',
    designation: '',
    organization: '',
    email: '',
    role_type: 'Guest' as Speaker['role_type'],
    preferred_duration: 45,
  });

  if (!plan) return null;

  const filtered = plan.speakers.filter((s) => {
    const matchesSearch =
      !search.trim() ||
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      s.organization.toLowerCase().includes(search.toLowerCase()) ||
      s.expertise_json.some((ex) => ex.toLowerCase().includes(search.toLowerCase()));
    const matchesStatus = statusFilter === 'All' || s.confirmation_status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createSpeaker(activeEventId, {
        ...form,
        confirmation_status: 'Invited',
      });
      setForm({ name: '', designation: '', organization: '', email: '', role_type: 'Guest', preferred_duration: 45 });
      setShowAdd(false);
      await refreshPlan();
      notify('Speaker added as Invited (confirm manually once accepted).', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to add speaker', 'error');
    }
  };

  const handleStatusChange = async (speakerId: string, nextStatus: SpeakerConfirmationStatus) => {
    try {
      await api.updateSpeaker(speakerId, { confirmation_status: nextStatus });
      await refreshPlan();
      notify(`Speaker status updated to ${nextStatus}.`, 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update status', 'error');
    }
  };

  const handleCsvImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const lines = String(reader.result || '')
        .split(/\r?\n/)
        .filter((l) => l.trim());
      let added = 0;
      for (let i = 0; i < lines.length; i++) {
        const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
        if (i === 0 && /name/i.test(cols[0])) continue;
        if (cols[0]) {
          await api.createSpeaker(activeEventId, {
            name: cols[0],
            designation: cols[1] || 'Speaker',
            organization: cols[2] || 'Partner Org',
            email: cols[3] || `${cols[0].toLowerCase().replace(/\s+/g, '.')}@example.org`,
            confirmation_status: 'Invited',
          });
          added++;
        }
      }
      await refreshPlan();
      notify(`Imported ${added} speaker(s) with Invited status.`, 'success');
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Speaker Management</h1>
          <p className="text-sm text-[#57534E] dark:text-[#A8A29E]">
            {plan.speakers.length} speakers · Manual confirmation strictly enforced (AI never auto-confirms)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] px-3 py-2 text-xs font-medium hover:border-[#C2410C] dark:hover:border-[#EA580C]">
            <Upload className="h-3.5 w-3.5" /> Import CSV
            <input type="file" accept=".csv" onChange={handleCsvImport} className="hidden" />
          </label>
          <a
            href={`/api/events/${activeEventId}/export/speakers.csv`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] px-3 py-2 text-xs font-medium hover:border-[#C2410C] dark:hover:border-[#EA580C]"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </a>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] px-4 py-2 text-xs font-semibold text-white transition-colors"
          >
            <Plus className="h-3.5 w-3.5" /> Add Speaker
          </button>
        </div>
      </div>

      {showAdd && (
        <form onSubmit={handleAdd} className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input required placeholder="Full name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm" />
          <input required placeholder="Designation" value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm" />
          <input required placeholder="Organization" value={form.organization} onChange={(e) => setForm({ ...form, organization: e.target.value })} className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm" />
          <input required type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm" />
          <select value={form.role_type} onChange={(e) => setForm({ ...form, role_type: e.target.value as Speaker['role_type'] })} className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#191614] px-3 py-2 text-sm">
            <option value="Keynote">Keynote</option>
            <option value="Guest">Guest</option>
            <option value="Panelist">Panelist</option>
            <option value="Workshop Instructor">Workshop Instructor</option>
          </select>
          <button type="submit" className="rounded-lg bg-[#C2410C] hover:bg-[#9A3412] px-4 py-2 text-xs font-semibold text-white transition-colors">
            Save Speaker (Invited)
          </button>
        </form>
      )}

      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#57534E] dark:text-[#A8A29E]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search speakers, organizations, or expertise..."
            className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <div className="flex items-center gap-1 rounded-lg bg-[#F4EFE6] dark:bg-[#1E1B18] p-1 border border-[#E6DFD3] dark:border-[#312B26]">
          {['All', 'Confirmed', 'Pending', 'Invited', 'Declined'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                statusFilter === st ? 'bg-[#C2410C] text-white' : 'text-[#57534E] dark:text-[#A8A29E]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Speaker Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((s) => {
          const assignedCount = plan.sessions.filter((ses) => ses.speaker_id === s.id).length;
          const initials = s.name
            .split(' ')
            .map((p) => p[0])
            .join('')
            .slice(0, 2)
            .toUpperCase();

          return (
            <div key={s.id} className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {s.profile_image_url ? (
                    <img
                      src={s.profile_image_url}
                      alt={s.name}
                      referrerPolicy="no-referrer"
                      className="h-11 w-11 rounded-lg object-cover shrink-0 border border-[#E6DFD3] dark:border-[#312B26]"
                    />
                  ) : (
                    <div className="h-11 w-11 rounded-lg bg-[#C2410C]/15 text-[#C2410C] dark:text-[#EA580C] font-display font-bold text-sm flex items-center justify-center shrink-0">
                      {initials}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="font-semibold text-sm truncate">{s.name}</div>
                    <div className="text-xs text-[#57534E] dark:text-[#A8A29E] truncate">
                      {s.designation} · {s.organization}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await api.deleteSpeaker(s.id);
                    await refreshPlan();
                    notify('Speaker removed.', 'info');
                  }}
                  className="text-[#57534E] dark:text-[#A8A29E] hover:text-[#B91C1C] dark:hover:text-[#EF4444] p-1"
                  aria-label={`Remove ${s.name}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="text-xs text-[#57534E] dark:text-[#A8A29E]">
                {s.role_type} · {assignedCount} session(s) · {s.preferred_duration} min
              </div>

              {s.expertise_json.length > 0 && (
                <div className="text-xs text-[#0F766E] dark:text-[#14B8A6] truncate">
                  {s.expertise_json.join(' · ')}
                </div>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-[#E6DFD3] dark:border-[#312B26]">
                <span className="text-xs text-[#57534E] dark:text-[#A8A29E]">Confirmation</span>
                <select
                  value={s.confirmation_status}
                  onChange={(e) => handleStatusChange(s.id, e.target.value as SpeakerConfirmationStatus)}
                  className={`rounded-md border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#191614] px-2.5 py-1 text-xs font-medium ${
                    s.confirmation_status === 'Confirmed'
                      ? 'text-[#15803D] dark:text-[#22C55E]'
                      : s.confirmation_status === 'Declined'
                      ? 'text-[#B91C1C] dark:text-[#EF4444]'
                      : 'text-[#B45309] dark:text-[#F59E0B]'
                  }`}
                >
                  <option value="Invited">Invited</option>
                  <option value="Pending">Pending</option>
                  <option value="Confirmed">Confirmed</option>
                  <option value="Declined">Declined</option>
                </select>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
