import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useConference } from '../context/ConferenceContext';
import { api } from '../services/api';

export default function TracksPage() {
  const { plan, activeEventId, refreshPlan, notify } = useConference();
  const [name, setName] = useState('');
  const [coordinator, setCoordinator] = useState('');
  const [description, setDescription] = useState('');

  if (!plan) return null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      await api.createTrack(activeEventId, {
        name,
        coordinator: coordinator || 'Track Lead',
        description: description || `Dedicated track for ${name}`,
        category: plan.event.category,
        expected_attendees: 150,
      });
      setName('');
      setCoordinator('');
      setDescription('');
      await refreshPlan();
      notify('Session track created.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to create track', 'error');
    }
  };

  const handleMoveSessionTrack = async (sessionId: string, nextTrackId: string) => {
    try {
      await api.updateSession(sessionId, { track_id: nextTrackId || null });
      await refreshPlan();
      notify('Session moved and schedule revalidated.', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to reassign session', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight">Session Tracks</h1>
        <p className="text-sm text-[#57534E] dark:text-[#A8A29E]">
          Manage parallel tracks, coordinators, and session distribution.
        </p>
      </div>

      <form onSubmit={handleCreate} className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-4 grid grid-cols-1 md:grid-cols-4 gap-3">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="New track name"
          className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm"
        />
        <input
          value={coordinator}
          onChange={(e) => setCoordinator(e.target.value)}
          placeholder="Track coordinator"
          className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm"
        />
        <input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Focus description"
          className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm"
        />
        <button type="submit" className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] px-4 py-2 text-xs font-semibold text-white transition-colors">
          <Plus className="h-3.5 w-3.5" /> Add Track
        </button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {plan.tracks.map((trk) => {
          const trkSessions = plan.sessions.filter((s) => s.track_id === trk.id);
          const roomNames = Array.from(
            new Set(trkSessions.map((s) => plan.rooms.find((r) => r.id === s.room_id)?.name).filter(Boolean))
          );
          const speakerCount = new Set(trkSessions.map((s) => s.speaker_id).filter(Boolean)).size;

          return (
            <div key={trk.id} className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-semibold">{trk.name}</h2>
                  <div className="text-xs text-[#57534E] dark:text-[#A8A29E]">
                    Coordinator: {trk.coordinator} · {trk.status}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await api.deleteTrack(trk.id);
                    await refreshPlan();
                    notify('Track deleted.', 'info');
                  }}
                  className="text-[#B91C1C] dark:text-[#EF4444] p-1"
                  aria-label={`Delete ${trk.name}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <p className="text-xs text-[#57534E] dark:text-[#A8A29E]">{trk.description}</p>
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#E6DFD3] dark:border-[#312B26] text-xs font-mono-num">
                <div>{trkSessions.length} sessions</div>
                <div>{speakerCount} speakers</div>
                <div>{trk.expected_attendees} cap</div>
              </div>
              <div className="text-xs text-[#57534E] dark:text-[#A8A29E]">
                Assigned rooms: {roomNames.length > 0 ? roomNames.join(', ') : 'None yet'}
              </div>

              {trkSessions.length > 0 && (
                <div className="space-y-1.5 pt-2">
                  <div className="text-xs font-semibold">Reassign Track Sessions</div>
                  {trkSessions.slice(0, 4).map((s) => (
                    <div key={s.id} className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate">{s.title}</span>
                      <select
                        value={s.track_id ?? ''}
                        onChange={(e) => handleMoveSessionTrack(s.id, e.target.value)}
                        className="rounded border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#191614] px-2 py-1 text-xs"
                      >
                        {plan.tracks.map((opt) => (
                          <option key={opt.id} value={opt.id}>{opt.name}</option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
