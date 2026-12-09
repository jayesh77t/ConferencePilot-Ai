import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { CurrencyCode, FullConferencePlan } from '../shared/types';
import { formatCurrency, formatDateRange, formatTimeShort } from './format';

export type ReportKind =
  | 'complete'
  | 'agenda'
  | 'speakers'
  | 'tracks'
  | 'rooms'
  | 'registration'
  | 'budget'
  | 'workshops'
  | 'risks'
  | 'tasks';

function addHeaderAndFooter(doc: jsPDF, plan: FullConferencePlan, reportTitle: string) {
  const pageCount = doc.getNumberOfPages();
  const timestamp = new Date().toLocaleString();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(120, 130, 145);
    doc.text(`${plan.event.name} · ${reportTitle}`, 14, 10);
    doc.text(`Generated ${timestamp} · Page ${i} of ${pageCount}`, 14, doc.internal.pageSize.getHeight() - 8);
  }
}

export function generateConferencePdfReport(plan: FullConferencePlan, kind: ReportKind, currency: CurrencyCode): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const trkMap = new Map(plan.tracks.map((t) => [t.id, t.name]));
  const spkMap = new Map(plan.speakers.map((s) => [s.id, s.name]));
  const rmMap = new Map(plan.rooms.map((r) => [r.id, r.name]));

  const titles: Record<ReportKind, string> = {
    complete: 'Complete Conference Execution Plan',
    agenda: 'Conference Agenda',
    speakers: 'Speaker Schedule Report',
    tracks: 'Track-Wise Schedule Report',
    rooms: 'Room Allocation Report',
    registration: 'Registration Capacity Report',
    budget: 'Budget Breakdown Report',
    workshops: 'Workshop Timetable Report',
    risks: 'Risk & Validation Report',
    tasks: 'Operational Task Checklist',
  };

  doc.setFillColor(28, 25, 23);
  doc.rect(0, 0, 210, 34, 'F');
  doc.setTextColor(251, 249, 245);
  doc.setFontSize(16);
  doc.text('ConferencePilot AI', 14, 14);
  doc.setFontSize(11);
  doc.setTextColor(234, 88, 12);
  doc.text(titles[kind], 14, 22);
  doc.setFontSize(9);
  doc.setTextColor(214, 207, 196);
  doc.text(
    `${plan.event.name} | ${plan.event.organization} | ${formatDateRange(plan.event.start_date, plan.event.end_date)} | ${plan.event.format}`,
    14,
    29
  );

  let y = 42;
  const addTable = (head: string[], body: Array<Array<string | number>>) => {
    autoTable(doc, {
      startY: y,
      head: [head],
      body,
      styles: { fontSize: 8, cellPadding: 2.5 },
      headStyles: { fillColor: [194, 65, 12], textColor: 255 },
      margin: { left: 14, right: 14 },
    });
    y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 10;
  };

  if (kind === 'complete' || kind === 'agenda') {
    addTable(
      ['Time', 'Title', 'Type', 'Track', 'Speaker', 'Room'],
      plan.sessions.map((s) => [
        `${s.start_time.slice(5, 10)} ${formatTimeShort(s.start_time)}–${formatTimeShort(s.end_time)}`,
        s.title,
        s.session_type,
        s.track_id ? trkMap.get(s.track_id) ?? 'Plenary' : 'Plenary',
        s.speaker_id ? spkMap.get(s.speaker_id) ?? '' : '—',
        s.room_id ? rmMap.get(s.room_id) ?? '' : '—',
      ])
    );
  }

  if (kind === 'complete' || kind === 'speakers') {
    addTable(
      ['Speaker', 'Role', 'Organization', 'Status', 'Sessions'],
      plan.speakers.map((s) => [
        s.name,
        s.role_type,
        s.organization,
        s.confirmation_status,
        plan.sessions.filter((ses) => ses.speaker_id === s.id).length,
      ])
    );
  }

  if (kind === 'tracks') {
    addTable(
      ['Track', 'Coordinator', 'Expected Attendees', 'Sessions', 'Status'],
      plan.tracks.map((t) => [
        t.name,
        t.coordinator,
        t.expected_attendees,
        plan.sessions.filter((s) => s.track_id === t.id).length,
        t.status,
      ])
    );
  }

  if (kind === 'complete' || kind === 'rooms') {
    addTable(
      ['Room', 'Type', 'Capacity', 'Bookings', 'Equipment'],
      plan.rooms.map((r) => [
        r.name,
        r.room_type,
        r.capacity,
        plan.sessions.filter((s) => s.room_id === r.id).length + plan.workshops.filter((w) => w.room_id === r.id).length,
        r.equipment_json.join(', '),
      ])
    );
  }

  if (kind === 'registration') {
    addTable(
      ['Category', 'Capacity', 'Registered', 'Waitlist Limit'],
      plan.registrationCategories.map((rc) => [rc.category_name, rc.capacity, rc.registered_count, rc.waitlist_limit])
    );
  }

  if (kind === 'complete' || kind === 'budget') {
    addTable(
      ['Category', 'Department', 'Estimated', 'Actual'],
      plan.budgetAllocations.map((b) => [
        b.category,
        b.department,
        formatCurrency(b.estimated_amount, currency),
        formatCurrency(b.actual_amount, currency),
      ])
    );
  }

  if (kind === 'complete' || kind === 'workshops') {
    addTable(
      ['Workshop', 'Instructor', 'Room', 'Time', 'Capacity'],
      plan.workshops.map((w) => [
        w.title,
        w.instructor_id ? spkMap.get(w.instructor_id) ?? '—' : '—',
        w.room_id ? rmMap.get(w.room_id) ?? '—' : '—',
        `${w.start_time.slice(5, 10)} ${formatTimeShort(w.start_time)}–${formatTimeShort(w.end_time)}`,
        `${w.registered_count}/${w.capacity}`,
      ])
    );
  }

  if (kind === 'complete' || kind === 'risks') {
    addTable(
      ['Severity', 'Category', 'Description', 'Agent', 'Status'],
      plan.risks.map((r) => [r.severity, r.category, r.description, r.responsible_agent, r.status])
    );
  }

  if (kind === 'complete' || kind === 'tasks') {
    addTable(
      ['Task', 'Department', 'Priority', 'Due Date', 'Status'],
      plan.tasks.map((t) => [t.title, t.department, t.priority, t.due_date, t.status])
    );
  }

  addHeaderAndFooter(doc, plan, titles[kind]);
  doc.save(`${plan.event.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${kind}.pdf`);
}
