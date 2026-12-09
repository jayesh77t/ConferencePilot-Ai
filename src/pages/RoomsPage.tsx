import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useConference } from '../context/ConferenceContext';
import { api } from '../services/api';
import type { Room } from '../shared/types';
import { formatTimeShort } from '../utils/format';

export default function RoomsPage() {
  const { plan, activeEventId, theme, refreshPlan, notify } = useConference();
  const [name, setName] = useState('');
  const [roomType, setRoomType] = useState<Room['room_type']>('Conference Room');
  const [capacity, setCapacity] = useState(200);

  if (!plan) return null;

  const isDark = theme === 'dark';
  const chartColors = {
    grid: isDark ? '#312B26' : '#E6DFD3',
    tick: isDark ? '#A8A29E' : '#57534E',
    tooltipBg: isDark ? '#1E1B18' : '#FFFFFF',
    tooltipBorder: isDark ? '#312B26' : '#E6DFD3',
    tooltipText: isDark ? '#F5F2EC' : '#1C1917',
    bar: isDark ? '#EA580C' : '#C2410C',
  };

  const chartData = plan.rooms.map((r) => ({
    name: r.name.length > 15 ? `${r.name.slice(0, 15)}…` : r.name,
    sessions: plan.sessions.filter((s) => s.room_id === r.id).length + plan.workshops.filter((w) => w.room_id === r.id).length,
    capacity: r.capacity,
  }));

  const handleAddRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      await api.createRoom(activeEventId, {
        name,
        room_type: roomType,
        capacity: Number(capacity),
        equipment_json: ['Projector', 'Microphone', 'Sound System', 'Internet'],
        accessibility_json: ['Step-free access'],
      });
      setName('');
      await refreshPlan();
      notify('Room added to venue inventory.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to add room', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight">Room & Venue Management</h1>
        <p className="text-sm text-[#57534E] dark:text-[#A8A29E]">
          {plan.event.venue_name} · Total Venue Capacity <span className="font-mono-num">{plan.event.venue_capacity.toLocaleString()}</span>
        </p>
      </div>

      {/* Add Room Form */}
      <form onSubmit={handleAddRoom} className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
        <input required placeholder="Room name" value={name} onChange={(e) => setName(e.target.value)} className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm" />
        <select value={roomType} onChange={(e) => setRoomType(e.target.value as Room['room_type'])} className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#191614] px-3 py-2 text-sm">
          <option value="Auditorium">Auditorium</option>
          <option value="Conference Room">Conference Room</option>
          <option value="Workshop Room">Workshop Room</option>
          <option value="Breakout Room">Breakout Room</option>
          <option value="Virtual Stage">Virtual Stage</option>
        </select>
        <input type="number" min={5} value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm font-mono-num" />
        <button type="submit" className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] px-4 py-2 text-xs font-semibold text-white transition-colors">
          <Plus className="h-3.5 w-3.5" /> Add Room
        </button>
      </form>

      {/* Utilization Chart */}
      <div className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-5">
        <h2 className="font-display text-base font-semibold mb-4">Room Capacity & Session Load</h2>
        <div className="h-60">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke={chartColors.grid} opacity={0.6} />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: chartColors.tick }} />
              <YAxis tick={{ fontSize: 11, fill: chartColors.tick }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: chartColors.tooltipBg,
                  borderColor: chartColors.tooltipBorder,
                  color: chartColors.tooltipText,
                  fontSize: 12,
                  borderRadius: 8,
                }}
              />
              <Bar dataKey="capacity" name="Capacity" fill={chartColors.bar} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Room Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {plan.rooms.map((r) => {
          const roomSessions = plan.sessions.filter((s) => s.room_id === r.id);
          const roomWorkshops = plan.workshops.filter((w) => w.room_id === r.id);

          return (
            <div key={r.id} className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-5 space-y-3">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-display text-base font-semibold">{r.name}</h3>
                  <div className="text-xs text-[#57534E] dark:text-[#A8A29E]">
                    {r.room_type} · Capacity <span className="font-mono-num">{r.capacity}</span>
                  </div>
                </div>
                <span className="font-mono-num text-xs text-[#0F766E] dark:text-[#14B8A6]">
                  {roomSessions.length + roomWorkshops.length} bookings
                </span>
              </div>

              <div className="text-xs text-[#57534E] dark:text-[#A8A29E]">
                Equipment: {r.equipment_json.join(' · ')}
              </div>
              <div className="text-xs text-[#57534E] dark:text-[#A8A29E]">
                Accessibility: {r.accessibility_json.join(' · ')}
              </div>

              <div className="pt-2 border-t border-[#E6DFD3] dark:border-[#312B26] space-y-1 text-xs">
                <div className="font-semibold">Occupied Slots</div>
                {roomSessions.length === 0 && roomWorkshops.length === 0 ? (
                  <div className="text-[#57534E] dark:text-[#A8A29E]">Available all day</div>
                ) : (
                  <div className="space-y-1 max-h-32 overflow-y-auto">
                    {roomSessions.map((s) => (
                      <div key={s.id} className="flex justify-between gap-2">
                        <span className="truncate">{s.title}</span>
                        <span className="font-mono-num shrink-0 text-[#0F766E] dark:text-[#14B8A6]">
                          {s.start_time.slice(5, 10)} {formatTimeShort(s.start_time)}–{formatTimeShort(s.end_time)}
                        </span>
                      </div>
                    ))}
                    {roomWorkshops.map((w) => (
                      <div key={w.id} className="flex justify-between gap-2">
                        <span className="truncate">Workshop: {w.title}</span>
                        <span className="font-mono-num shrink-0 text-[#C2410C] dark:text-[#EA580C]">
                          {w.start_time.slice(5, 10)} {formatTimeShort(w.start_time)}–{formatTimeShort(w.end_time)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
