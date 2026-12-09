import { Download, Plus } from 'lucide-react';
import { useState } from 'react';
import { useConference } from '../context/ConferenceContext';
import { api } from '../services/api';
import type { RiskSeverity, TaskStatus } from '../shared/types';
import { formatDateShort } from '../utils/format';

const DEPARTMENTS = [
  'All',
  'Venue',
  'Speakers',
  'Registration',
  'Finance',
  'Marketing',
  'Technical operations',
  'Workshops',
  'Catering',
  'Transportation',
  'Volunteers',
  'Sponsorship',
  'Guest relations',
];

export default function TasksPage() {
  const { plan, activeEventId, refreshPlan, notify } = useConference();
  const [deptFilter, setDeptFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [title, setTitle] = useState('');
  const [department, setDepartment] = useState('Venue');
  const [priority, setPriority] = useState<RiskSeverity>('Medium');
  const [dueDate, setDueDate] = useState('');

  if (!plan) return null;

  const filtered = plan.tasks.filter((t) => {
    const matchDept = deptFilter === 'All' || t.department === deptFilter;
    const matchStatus = statusFilter === 'All' || t.status === statusFilter;
    return matchDept && matchStatus;
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await api.createTask(activeEventId, {
      title,
      department,
      priority,
      due_date: dueDate || plan.event.start_date,
      assigned_role: `${department} Lead`,
      status: 'Not Started',
    });
    setTitle('');
    await refreshPlan();
    notify('Task added to checklist.', 'success');
  };

  const handleStatusChange = async (taskId: string, status: TaskStatus) => {
    await api.updateTask(taskId, { status });
    await refreshPlan();
    notify(`Task marked ${status}.`, 'info');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Task & Checklist Manager</h1>
          <p className="text-sm text-[#57534E] dark:text-[#A8A29E]">
            {plan.tasks.filter((t) => t.status === 'Completed').length} of {plan.tasks.length} tasks completed across departments
          </p>
        </div>
        <a
          href={`/api/events/${activeEventId}/export/tasks.csv`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] px-3 py-2 text-xs font-medium hover:border-[#C2410C] dark:hover:border-[#EA580C]"
        >
          <Download className="h-3.5 w-3.5" /> Export Tasks CSV
        </a>
      </div>

      <form onSubmit={handleCreate} className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-4 grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs">
        <input required placeholder="Task title" value={title} onChange={(e) => setTitle(e.target.value)} className="sm:col-span-2 rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm" />
        <select value={department} onChange={(e) => setDepartment(e.target.value)} className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#191614] px-3 py-2">
          {DEPARTMENTS.filter((d) => d !== 'All').map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </select>
        <select value={priority} onChange={(e) => setPriority(e.target.value as RiskSeverity)} className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#191614] px-3 py-2">
          <option value="Critical">Critical</option>
          <option value="High">High</option>
          <option value="Medium">Medium</option>
          <option value="Low">Low</option>
        </select>
        <div className="flex gap-2">
          <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-2 py-2 font-mono-num" />
          <button type="submit" className="rounded-lg bg-[#C2410C] hover:bg-[#9A3412] px-3 py-2 font-semibold text-white shrink-0 transition-colors">
            <Plus className="h-4 w-4" />
          </button>
        </div>
      </form>

      <div className="flex flex-wrap gap-3 items-center justify-between text-xs">
        <select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] px-3 py-2">
          {DEPARTMENTS.map((d) => (
            <option key={d} value={d}>{d === 'All' ? 'All Departments' : d}</option>
          ))}
        </select>

        <div className="flex items-center gap-1 rounded-lg bg-[#F4EFE6] dark:bg-[#1E1B18] p-1 border border-[#E6DFD3] dark:border-[#312B26]">
          {['All', 'Not Started', 'In Progress', 'Completed', 'Blocked'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-md px-3 py-1 font-medium transition-colors ${statusFilter === st ? 'bg-[#C2410C] text-white' : 'text-[#57534E] dark:text-[#A8A29E]'}`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] divide-y divide-[#E6DFD3] dark:divide-[#312B26]">
        {filtered.map((t) => (
          <div key={t.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="font-medium text-sm">{t.title}</div>
              <div className="text-xs text-[#57534E] dark:text-[#A8A29E]">
                {t.department} · {t.assigned_role} · Priority: {t.priority} · Due <span className="font-mono-num">{formatDateShort(t.due_date)}</span>
              </div>
              {t.description && <p className="text-xs text-[#57534E] dark:text-[#A8A29E]">{t.description}</p>}
            </div>

            <select
              value={t.status}
              onChange={(e) => handleStatusChange(t.id, e.target.value as TaskStatus)}
              className={`rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#191614] px-3 py-1.5 text-xs font-medium shrink-0 ${
                t.status === 'Completed'
                  ? 'text-[#15803D] dark:text-[#22C55E]'
                  : t.status === 'Blocked'
                  ? 'text-[#B91C1C] dark:text-[#EF4444]'
                  : t.status === 'In Progress'
                  ? 'text-[#0F766E] dark:text-[#14B8A6]'
                  : ''
              }`}
            >
              <option value="Not Started">Not Started</option>
              <option value="In Progress">In Progress</option>
              <option value="Completed">Completed</option>
              <option value="Blocked">Blocked</option>
            </select>
          </div>
        ))}
      </div>
    </div>
  );
}
