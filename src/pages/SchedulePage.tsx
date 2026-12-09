import { AlertTriangle, CheckCircle2, Edit3, Plus, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useConference } from '../context/ConferenceContext';
import { api } from '../services/api';
import type { Session } from '../shared/types';
import { formatDateShort, formatTimeShort } from '../utils/format';

type ScheduleView = 'day' | 'week' | 'track' | 'room' | 'timeline';

export default function SchedulePage() {
  const { plan, activeEventId, refreshPlan, notify } = useConference();
  const [view, setView] = useState<ScheduleView>('day');
  const [selectedDay, setSelectedDay] = useState<string>('');
  const [editing, setEditing] = useState<Partial<Session> | null>(null);
  const [saving, setSaving] = useState(false);

  const days = useMemo(() => {
    if (!plan) return [];
    const set = new Set(plan.sessions.map((s) => s.start_time.slice(0, 10)));
    return Array.from(set).sort();
  }, [plan]);

  if (!plan) return null;

  const activeDay = selectedDay && days.includes(selectedDay) ? selectedDay : days[0] ?? plan.event.start_date;
  const trackMap = new Map(plan.tracks.map((t) => [t.id, t]));
  const speakerMap = new Map(plan.speakers.map((s) => [s.id, s]));
  const roomMap = new Map(plan.rooms.map((r) => [r.id, r]));

  const conflicts = plan.validation.conflicts;
  const sessionConflicts = (id: string) => conflicts.filter((c) => c.affected_resource === id);

  const handleSaveSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      if (editing.id) {
        const res = await api.updateSession(editing.id, editing);
        notify(
          res.validation.summary.critical > 0
            ? `Saved, but ${res.validation.summary.critical} critical conflict(s) detected!`
            : 'Session updated and validated.',
          res.validation.summary.critical > 0 ? 'warning' : 'success'
        );
      } else {
        const res = await api.createSession(activeEventId, editing);
        notify(
          res.validation.summary.critical > 0
            ? `Session added with ${res.validation.summary.critical} conflict(s).`
            : 'Session created and validated.',
          res.validation.summary.critical > 0 ? 'warning' : 'success'
        );
      }
      setEditing(null);
      await refreshPlan();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save session', 'error');
    } finally {
      setSaving(false);
    }
  };

  const renderSessionRow = (s: Session) => {
    const trk = s.track_id ? trackMap.get(s.track_id) : null;
    const spk = s.speaker_id ? speakerMap.get(s.speaker_id) : null;
    const rm = s.room_id ? roomMap.get(s.room_id) : null;
    const issues = sessionConflicts(s.id);

    return (
      <div
        key={s.id}
        className={`rounded-lg border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          issues.length > 0
            ? 'border-[#B91C1C]/60 dark:border-[#EF4444]/60 bg-[#B91C1C]/5'
            : 'border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18]'
        }`}
      >
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#57534E] dark:text-[#A8A29E]">
            <span className="font-mono-num font-semibold text-[#0F766E] dark:text-[#14B8A6]">
              {s.start_time.slice(0, 10)} · {formatTimeShort(s.start_time)}–{formatTimeShort(s.end_time)}
            </span>
            <span aria-hidden="true">·</span>
            <span>{s.session_type}</span>
            {trk && (
              <>
                <span aria-hidden="true">·</span>
                <span>{trk.name}</span>
              </>
            )}
          </div>
          <div className="font-medium text-sm">{s.title}</div>
          <div className="text-xs text-[#57534E] dark:text-[#A8A29E]">
            {spk ? `${spk.name} (${spk.confirmation_status})` : 'No speaker'} · {rm ? `${rm.name} (cap ${rm.capacity})` : 'No room'} · {s.expected_attendees} attendees
          </div>
          {issues.map((iss) => (
            <div key={iss.id} className="flex items-center gap-1.5 text-xs text-[#B91C1C] dark:text-[#EF4444] pt-1">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>{iss.description}</span>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setEditing({ ...s })}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DFD3] dark:border-[#312B26] px-3 py-1.5 text-xs font-medium hover:border-[#C2410C] dark:hover:border-[#EA580C] shrink-0"
        >
          <Edit3 className="h-3.5 w-3.5" /> Edit
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Conference Schedule</h1>
          <p className="text-sm text-[#57534E] dark:text-[#A8A29E]">
            Interactive multi-track calendar with automatic deterministic conflict checks on every edit.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg bg-[#F4EFE6] dark:bg-[#1E1B18] p-1 border border-[#E6DFD3] dark:border-[#312B26]">
            {(
              [
                ['day', 'Day'],
                ['week', 'Week'],
                ['track', 'Track'],
                ['room', 'Room'],
                ['timeline', 'Timeline'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setView(id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  view === id ? 'bg-[#C2410C] text-white' : 'text-[#57534E] dark:text-[#A8A29E]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              setEditing({
                title: '',
                description: '',
                session_type: 'Technical Talk',
                track_id: plan.tracks[0]?.id ?? null,
                speaker_id: plan.speakers[0]?.id ?? null,
                room_id: plan.rooms[0]?.id ?? null,
                start_time: `${activeDay}T10:00:00`,
                end_time: `${activeDay}T10:45:00`,
                expected_attendees: 100,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#C2410C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9A3412] whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" /> Add Session
          </button>
        </div>
      </div>

      {/* Inline Validation Banner */}
      <div
        className={`rounded-xl border p-4 flex items-center justify-between text-xs ${
          plan.validation.summary.critical > 0
            ? 'border-[#B91C1C]/40 dark:border-[#EF4444]/40 bg-[#B91C1C]/10 text-[#B91C1C] dark:text-[#EF4444]'
            : 'border-[#15803D]/40 dark:border-[#22C55E]/40 bg-[#15803D]/10 text-[#15803D] dark:text-[#22C55E]'
        }`}
      >
        <div className="flex items-center gap-2 font-medium">
          {plan.validation.summary.critical > 0 ? <AlertTriangle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
          <span>
            {plan.validation.summary.critical > 0
              ? `${plan.validation.summary.critical} critical scheduling conflict(s) require resolution.`
              : `All ${plan.sessions.length} sessions verified with zero speaker or room overlaps.`}
          </span>
        </div>
        <span className="font-mono-num">{plan.validation.decision}</span>
      </div>

      {/* View Modes */}
      {view === 'day' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {days.map((d, idx) => (
              <button
                key={d}
                type="button"
                onClick={() => setSelectedDay(d)}
                className={`rounded-lg border px-4 py-2 text-xs font-medium ${
                  activeDay === d
                    ? 'border-[#C2410C] bg-[#C2410C]/15 text-[#C2410C] dark:border-[#EA580C] dark:text-[#EA580C]'
                    : 'border-[#E6DFD3] dark:border-[#312B26]'
                }`}
              >
                Day {idx + 1} · {formatDateShort(d)}
              </button>
            ))}
          </div>
          <div className="space-y-3">
            {plan.sessions.filter((s) => s.start_time.startsWith(activeDay)).map(renderSessionRow)}
          </div>
        </div>
      )}

      {view === 'week' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {days.map((d, idx) => (
            <div key={d} className="space-y-3">
              <h2 className="font-display text-base font-semibold">
                Day {idx + 1} · {formatDateShort(d)}
              </h2>
              {plan.sessions.filter((s) => s.start_time.startsWith(d)).map(renderSessionRow)}
            </div>
          ))}
        </div>
      )}

      {view === 'track' && (
        <div className="space-y-6">
          {plan.tracks.map((trk) => (
            <div key={trk.id} className="space-y-3">
              <div className="flex items-center justify-between border-b border-[#E6DFD3] dark:border-[#312B26] pb-2">
                <h2 className="font-display text-base font-semibold">{trk.name}</h2>
                <span className="text-xs text-[#57534E] dark:text-[#A8A29E]">Lead: {trk.coordinator}</span>
              </div>
              <div className="space-y-2.5">
                {plan.sessions.filter((s) => s.track_id === trk.id).map(renderSessionRow)}
              </div>
            </div>
          ))}
        </div>
      )}

      {view === 'room' && (
        <div className="space-y-6">
          {plan.rooms.map((rm) => (
            <div key={rm.id} className="space-y-3">
              <div className="flex items-center justify-between border-b border-[#E6DFD3] dark:border-[#312B26] pb-2">
                <h2 className="font-display text-base font-semibold">{rm.name}</h2>
                <span className="font-mono-num text-xs text-[#57534E] dark:text-[#A8A29E]">
                  {rm.room_type} · Cap {rm.capacity}
                </span>
              </div>
              <div className="space-y-2.5">
                {plan.sessions.filter((s) => s.room_id === rm.id).map(renderSessionRow)}
              </div>
            </div>
          ))}
        </div>
      )}

      {view === 'timeline' && (
        <div className="space-y-2.5">
          {plan.sessions
            .slice()
            .sort((a, b) => a.start_time.localeCompare(b.start_time))
            .map(renderSessionRow)}
        </div>
      )}

      {/* Edit / Create Session Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={handleSaveSession}
            className="w-full max-w-lg rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold">{editing.id ? 'Edit Session' : 'New Session'}</h2>
              <button type="button" onClick={() => setEditing(null)} className="p-1">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="sm:col-span-2 space-y-1">
                <span>Session Title</span>
                <input
                  required
                  value={editing.title || ''}
                  onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                  className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm"
                />
              </label>

              <label className="space-y-1">
                <span>Track</span>
                <select
                  value={editing.track_id ?? ''}
                  onChange={(e) => setEditing({ ...editing, track_id: e.target.value || null })}
                  className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#191614] px-3 py-2 text-sm"
                >
                  <option value="">Plenary / Shared</option>
                  {plan.tracks.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span>Room</span>
                <select
                  value={editing.room_id ?? ''}
                  onChange={(e) => setEditing({ ...editing, room_id: e.target.value || null })}
                  className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#191614] px-3 py-2 text-sm"
                >
                  <option value="">Unassigned</option>
                  {plan.rooms.map((r) => (
                    <option key={r.id} value={r.id}>{r.name} (Cap {r.capacity})</option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span>Speaker</span>
                <select
                  value={editing.speaker_id ?? ''}
                  onChange={(e) => setEditing({ ...editing, speaker_id: e.target.value || null })}
                  className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#191614] px-3 py-2 text-sm"
                >
                  <option value="">Unassigned</option>
                  {plan.speakers.map((s) => (
                    <option key={s.id} value={s.id}>{s.name} ({s.confirmation_status})</option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span>Expected Attendees</span>
                <input
                  type="number"
                  min={0}
                  value={editing.expected_attendees ?? 100}
                  onChange={(e) => setEditing({ ...editing, expected_attendees: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm font-mono-num"
                />
              </label>

              <label className="space-y-1">
                <span>Start (ISO)</span>
                <input
                  required
                  value={editing.start_time || ''}
                  onChange={(e) => setEditing({ ...editing, start_time: e.target.value })}
                  className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-xs font-mono-num"
                />
              </label>

              <label className="space-y-1">
                <span>End (ISO)</span>
                <input
                  required
                  value={editing.end_time || ''}
                  onChange={(e) => setEditing({ ...editing, end_time: e.target.value })}
                  className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-xs font-mono-num"
                />
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditing(null)} className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] px-4 py-2 text-xs">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="rounded-lg bg-[#C2410C] hover:bg-[#9A3412] px-4 py-2 text-xs font-semibold text-white">
                {saving ? 'Validating...' : 'Save & Revalidate'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
