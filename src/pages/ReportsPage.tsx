import { Download, FileText } from 'lucide-react';
import { useConference } from '../context/ConferenceContext';
import { generateConferencePdfReport, type ReportKind } from '../utils/pdfExport';

const PDF_REPORTS: Array<{ kind: ReportKind; title: string; desc: string }> = [
  { kind: 'complete', title: 'Complete Conference Execution Plan', desc: 'Master packet combining agenda, speakers, rooms, budget, workshops, tasks, and risk audit.' },
  { kind: 'agenda', title: 'Conference Agenda', desc: 'Chronological schedule of keynotes, parallel tracks, breaks, and networking blocks.' },
  { kind: 'speakers', title: 'Speaker Schedule', desc: 'Roster of all speakers, confirmation statuses, and session counts.' },
  { kind: 'tracks', title: 'Track-Wise Schedule', desc: 'Parallel session track coordinators, attendee targets, and counts.' },
  { kind: 'rooms', title: 'Room Allocation Report', desc: 'Venue capacity, equipment lists, and total room booking load.' },
  { kind: 'registration', title: 'Registration Capacity Report', desc: 'Ticket category quotas, registered counts, and waitlist thresholds.' },
  { kind: 'budget', title: 'Budget Breakdown', desc: 'Estimated vs actual department allocations in active currency.' },
  { kind: 'workshops', title: 'Workshop Timetable', desc: 'Hands-on labs, instructors, room assignments, and seat capacities.' },
  { kind: 'risks', title: 'Risk & Validation Report', desc: 'Devil\'s Advocate audit findings, severities, and resolution statuses.' },
  { kind: 'tasks', title: 'Operational Task Checklist', desc: '15-department milestones, priorities, and completion state.' },
];

export default function ReportsPage() {
  const { plan, activeEventId, currency, notify } = useConference();

  if (!plan) return null;

  const handleDownloadPdf = (kind: ReportKind, title: string) => {
    generateConferencePdfReport(plan, kind, currency);
    notify(`Generated PDF: ${title}`, 'success');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight">Reports & Exports</h1>
        <p className="text-sm text-[#57534E] dark:text-[#A8A29E]">
          Export branded PDF packets or download structured CSV tables directly from SQLite.
        </p>
      </div>

      {/* CSV Exports */}
      <div className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-5 space-y-3">
        <h2 className="font-display text-base font-semibold">CSV Dataset Exports</h2>
        <div className="flex flex-wrap gap-3">
          {[
            ['schedule.csv', 'Schedule CSV'],
            ['speakers.csv', 'Speakers CSV'],
            ['budget.csv', 'Budget CSV'],
            ['attendees.csv', 'Attendees CSV'],
            ['tasks.csv', 'Tasks CSV'],
          ].map(([file, label]) => (
            <a
              key={file}
              href={`/api/events/${activeEventId}/export/${file}`}
              className="inline-flex items-center gap-2 rounded-lg border border-[#E6DFD3] dark:border-[#312B26] px-4 py-2 text-xs font-medium hover:border-[#C2410C] dark:hover:border-[#EA580C]"
            >
              <Download className="h-3.5 w-3.5 text-[#0F766E] dark:text-[#14B8A6]" /> {label}
            </a>
          ))}
        </div>
      </div>

      {/* 10 PDF Reports */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {PDF_REPORTS.map((r) => (
          <div key={r.kind} className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-5 flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 font-display text-sm font-semibold">
                <FileText className="h-4 w-4 text-[#C2410C] dark:text-[#EA580C] shrink-0" />
                <span>{r.title}</span>
              </div>
              <p className="text-xs text-[#57534E] dark:text-[#A8A29E]">{r.desc}</p>
            </div>
            <button
              type="button"
              onClick={() => handleDownloadPdf(r.kind, r.title)}
              className="rounded-lg bg-[#C2410C] hover:bg-[#9A3412] px-3.5 py-2 text-xs font-semibold text-white shrink-0 whitespace-nowrap transition-colors"
            >
              Download PDF
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
