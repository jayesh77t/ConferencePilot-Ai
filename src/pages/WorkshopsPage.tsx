import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useConference } from '../context/ConferenceContext';
import { api } from '../services/api';
import { formatTimeShort } from '../utils/format';

export default function WorkshopsPage() {
  const { plan, activeEventId, refreshPlan, notify } = useConference();
  const [title, setTitle] = useState('');
  const [instructorId, setInstructorId] = useState('');
  const [roomId, setRoomId] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [capacity, setCapacity] = useState(60);

  if (!plan) return null;

  const defaultDay = plan.event.start_date;

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    try {
      const res = await api.createWorkshop(activeEventId, {
        title,
        instructor_id: instructorId || plan.speakers[0]?.id || null,
        room_id: roomId || plan.rooms[0]?.id || null,
        track_id: plan.tracks[0]?.id ?? null,
        start_time: startTime || `${defaultDay}T14:00:00`,
        end_time: endTime || `${defaultDay}T15:30:00`,
        capacity: Number(capacity),
      });
      setTitle('');
      await refreshPlan();
      notify(
        res.validation.summary.critical > 0
          ? `Workshop saved with ${res.validation.summary.critical} conflict(s) detected.`
          : 'Workshop scheduled and validated.',
        res.validation.summary.critical > 0 ? 'warning' : 'success'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to add workshop', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight">Workshop Management</h1>
        <p className="text-sm text-[#57534E] dark:text-[#A8A29E]">
          Hands-on technical labs with instructor, room, and seating capacity validation.
        </p>
      </div>

      <form onSubmit={handleAdd} className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-4 grid grid-cols-1 md:grid-cols-6 gap-3 text-xs">
        <input required placeholder="Workshop title" value={title} onChange={(e) => setTitle(e.target.value)} className="md:col-span-2 rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm" />
        <select value={instructorId} onChange={(e) => setInstructorId(e.target.value)} className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#191614] px-3 py-2">
          <option value="">Select Instructor</option>
          {plan.speakers.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
        <select value={roomId} onChange={(e) => setRoomId(e.target.value)} className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#191614] px-3 py-2">
          <option value="">Select Room</option>
          {plan.rooms.map((r) => (
            <option key={r.id} value={r.id}>{r.name} ({r.capacity})</option>
          ))}
        </select>
        <input type="number" min={5} value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 font-mono-num" />
        <button type="submit" className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] px-4 py-2 font-semibold text-white transition-colors">
          <Plus className="h-3.5 w-3.5" /> Add Workshop
        </button>
        <input placeholder={`Start (${defaultDay}T14:00:00)`} value={startTime} onChange={(e) => setStartTime(e.target.value)} className="md:col-span-3 rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-1.5 font-mono-num" />
        <input placeholder={`End (${defaultDay}T15:30:00)`} value={endTime} onChange={(e) => setEndTime(e.target.value)} className="md:col-span-3 rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-1.5 font-mono-num" />
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {plan.workshops.map((w) => {
          const instr = plan.speakers.find((s) => s.id === w.instructor_id);
          const room = plan.rooms.find((r) => r.id === w.room_id);
          const trk = plan.tracks.find((t) => t.id === w.track_id);
          return (
            <div key={w.id} className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-5 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-semibold">{w.title}</h2>
                  <div className="text-xs text-[#0F766E] dark:text-[#14B8A6] font-mono-num">
                    {w.start_time.slice(0, 10)} · {formatTimeShort(w.start_time)}–{formatTimeShort(w.end_time)}
                  </div>
                </div>
                <span className="font-mono-num text-xs text-[#57534E] dark:text-[#A8A29E]">
                  {w.registered_count}/{w.capacity} seats
                </span>
              </div>
              <p className="text-xs text-[#57534E] dark:text-[#A8A29E]">{w.description}</p>
              <div className="pt-2 border-t border-[#E6DFD3] dark:border-[#312B26] text-xs text-[#57534E] dark:text-[#A8A29E] space-y-1">
                <div>Instructor: {instr?.name ?? 'Unassigned'} · Room: {room?.name ?? 'Unassigned'} · Track: {trk?.name ?? 'General'}</div>
                <div>Materials: {w.required_materials || 'Standard laptop'} · Prerequisites: {w.prerequisites || 'None'}</div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
