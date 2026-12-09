import { ArrowLeft, ArrowRight, Check, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useConference } from '../context/ConferenceContext';
import { api } from '../services/api';
import type { CurrencyCode } from '../shared/types';

const STEPS = [
  'Basic Info',
  'Dates & Deadlines',
  'Attendees',
  'Speakers',
  'Tracks',
  'Rooms & Venue',
  'Budget',
  'Instructions',
  'Review & Generate',
];

const CATEGORIES = [
  'Technology',
  'Business',
  'Artificial Intelligence',
  'Healthcare',
  'Finance',
  'Education',
  'Marketing',
  'Entrepreneurship',
  'Academic',
  'General',
];

export default function CreateConferencePage() {
  const navigate = useNavigate();
  const { setActiveEventId, refreshEvents, notify } = useConference();
  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Step 1
  const [name, setName] = useState('Enterprise Cloud & AI Conference 2027');
  const [organization, setOrganization] = useState('Apex Tech Forum');
  const [description, setDescription] = useState('Two-day enterprise conference uniting platform engineers, AI architects, and security leaders.');
  const [category, setCategory] = useState('Technology');
  const [format, setFormat] = useState<'In-person' | 'Virtual' | 'Hybrid'>('Hybrid');
  const [theme, setTheme] = useState('Resilient Autonomous Systems');
  const [targetAudience, setTargetAudience] = useState('Engineering Leaders, Architects, Security Teams');
  const [industry, setIndustry] = useState('Enterprise Software');

  // Step 2
  const [startDate, setStartDate] = useState('2027-05-14');
  const [endDate, setEndDate] = useState('2027-05-15');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('18:00');
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [regOpenDate, setRegOpenDate] = useState('2027-02-01');
  const [regCloseDate, setRegCloseDate] = useState('2027-05-10');
  const [speakerDeadline, setSpeakerDeadline] = useState('2027-03-15');
  const [agendaDeadline, setAgendaDeadline] = useState('2027-04-01');

  // Step 3
  const [expectedAttendees, setExpectedAttendees] = useState(600);
  const [maxRegistrationCapacity, setMaxRegistrationCapacity] = useState(700);
  const [vipCount, setVipCount] = useState(80);
  const [generalCount, setGeneralCount] = useState(400);
  const [studentCount, setStudentCount] = useState(80);
  const [speakerAttendeeCount, setSpeakerAttendeeCount] = useState(20);
  const [staffCount, setStaffCount] = useState(40);
  const [registrationType, setRegistrationType] = useState<'Free' | 'Paid' | 'Invitation-only' | 'Mixed'>('Mixed');

  // Step 4
  const [totalSpeakers, setTotalSpeakers] = useState(20);
  const [keynoteSpeakers, setKeynoteSpeakers] = useState(3);
  const [guestSpeakers, setGuestSpeakers] = useState(9);
  const [panelists, setPanelists] = useState(4);
  const [workshopInstructors, setWorkshopInstructors] = useState(4);
  const [defaultSessionDuration, setDefaultSessionDuration] = useState(45);
  const [knownSpeakers, setKnownSpeakers] = useState<Array<{ name: string; email: string; organization: string; role: string }>>([]);
  const [newSpkName, setNewSpkName] = useState('');
  const [newSpkEmail, setNewSpkEmail] = useState('');
  const [newSpkOrg, setNewSpkOrg] = useState('');

  // Step 5
  const [trackNames, setTrackNames] = useState<string[]>([
    'Artificial Intelligence',
    'Cloud Computing',
    'Cybersecurity',
    'Data Science',
  ]);
  const [newTrack, setNewTrack] = useState('');

  // Step 6
  const [venueName, setVenueName] = useState('Hyderabad International Convention Centre');
  const [venueAddress, setVenueAddress] = useState('Novotel & HICC Complex, Kondapur');
  const [venueCapacity, setVenueCapacity] = useState(800);
  const [conferenceRooms, setConferenceRooms] = useState(4);
  const [auditoriums, setAuditoriums] = useState(1);
  const [workshopRooms, setWorkshopRooms] = useState(2);
  const [breakoutRooms, setBreakoutRooms] = useState(1);
  const [internetMbps, setInternetMbps] = useState(5000);
  const [equipment, setEquipment] = useState<string[]>(['Projector', 'Microphone', 'Sound System', 'Internet', 'Hybrid Livestream']);

  // Step 7
  const [totalBudget, setTotalBudget] = useState(1200000);
  const [currency, setCurrency] = useState<CurrencyCode>('INR');

  // Step 8
  const [additionalInstructions, setAdditionalInstructions] = useState(
    'Include opening and closing keynotes, four parallel technical tracks, hands-on labs, and a 7% contingency reserve.'
  );

  const suggestMoreTracks = () => {
    const suggestions: Record<string, string[]> = {
      Technology: ['Platform Engineering', 'Developer Experience'],
      'Artificial Intelligence': ['AI Safety & Governance', 'Multimodal Agents'],
      Business: ['Executive Leadership', 'Go-To-Market Strategy'],
      Healthcare: ['Clinical AI', 'Digital Diagnostics'],
      Finance: ['FinTech Infrastructure', 'Quantitative Risk'],
    };
    const pool = suggestions[category] ?? ['Innovation & Strategy', 'Industry Case Studies'];
    const next = pool.find((p) => !trackNames.includes(p));
    if (next) {
      setTrackNames((prev) => [...prev, next]);
      notify(`Added suggested track: ${next}`, 'info');
    } else {
      notify('All category track suggestions already included', 'info');
    }
  };

  const handleImportSpeakerCsv = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const lines = text.split(/\r?\n/).filter((l) => l.trim());
      const imported: Array<{ name: string; email: string; organization: string; role: string }> = [];
      for (let i = 0; i < lines.length; i++) {
        const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
        if (i === 0 && /name/i.test(cols[0])) continue;
        if (cols[0]) {
          imported.push({
            name: cols[0],
            email: cols[1] || `${cols[0].toLowerCase().replace(/\s+/g, '.')}@example.org`,
            organization: cols[2] || 'Partner Organization',
            role: cols[3] || 'Guest',
          });
        }
      }
      setKnownSpeakers((prev) => [...prev, ...imported]);
      notify(`Imported ${imported.length} speaker(s) as Invited (manual confirmation required)`, 'success');
    };
    reader.readAsText(file);
  };

  const handleGenerate = async () => {
    setError(null);
    if (endDate < startDate) {
      setError('End date must be on or after start date.');
      return;
    }
    setSubmitting(true);
    try {
      const created = await api.createEvent({
        name,
        organization,
        description,
        category,
        format,
        start_date: startDate,
        end_date: endDate,
        timezone,
        expected_attendees: Number(expectedAttendees),
        total_budget: Number(totalBudget),
        currency,
        venue_name: venueName,
        venue_capacity: Number(venueCapacity),
        configuration_json: {
          organizationName: organization,
          theme,
          targetAudience,
          industry,
          startTime,
          endTime,
          registrationOpenDate: regOpenDate,
          registrationCloseDate: regCloseDate,
          speakerSubmissionDeadline: speakerDeadline,
          agendaPublicationDeadline: agendaDeadline,
          maxRegistrationCapacity: Number(maxRegistrationCapacity),
          attendeeBreakdown: {
            vip: Number(vipCount),
            general: Number(generalCount),
            student: Number(studentCount),
            speaker: Number(speakerAttendeeCount),
            staff: Number(staffCount),
          },
          registrationType,
          speakerCounts: {
            total: Number(totalSpeakers),
            keynote: Number(keynoteSpeakers),
            guest: Number(guestSpeakers),
            panelist: Number(panelists),
            workshopInstructor: Number(workshopInstructors),
          },
          defaultSessionDuration: Number(defaultSessionDuration),
          trackNames,
          venueAddress,
          roomSummary: {
            conferenceRooms: Number(conferenceRooms),
            auditoriums: Number(auditoriums),
            workshopRooms: Number(workshopRooms),
            mainStage: true,
            breakoutRooms: Number(breakoutRooms),
            networkingArea: true,
            diningArea: true,
            accessibility: ['Step-free access', 'Wheelchair seating'],
            equipment,
            internetMbps: Number(internetMbps),
          },
          budgetOverrides: {},
          additionalInstructions,
        },
      });

      const newId = created.event.id;
      for (const ks of knownSpeakers) {
        await api.createSpeaker(newId, {
          name: ks.name,
          email: ks.email,
          organization: ks.organization,
          role_type: (['Keynote', 'Guest', 'Panelist', 'Workshop Instructor'].includes(ks.role) ? ks.role : 'Guest') as
            | 'Keynote'
            | 'Guest'
            | 'Panelist'
            | 'Workshop Instructor',
          confirmation_status: 'Invited',
        });
      }

      await api.runPlanning(newId, { injectDemoConflict: true });
      await refreshEvents();
      setActiveEventId(newId);
      notify('Conference plan generated and audited by all 3 AI agents!', 'success');
      navigate('/app/agents');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate conference plan');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Create Conference Wizard</h1>
          <p className="text-sm text-[#57534E] dark:text-[#A8A29E]">
            Configure event constraints and launch Mastermind, Workhorse, and Devil&apos;s Advocate.
          </p>
        </div>
        <div className="font-mono-num text-xs text-[#0F766E] dark:text-[#14B8A6]">
          Step {step + 1} of {STEPS.length} · {STEPS[step]}
        </div>
      </div>

      {/* Stepper Bar */}
      <div className="grid grid-cols-3 sm:grid-cols-9 gap-1.5">
        {STEPS.map((label, idx) => (
          <button
            key={label}
            type="button"
            onClick={() => setStep(idx)}
            className={`rounded-lg px-2 py-2 text-xs font-medium text-left truncate border transition-colors ${
              idx === step
                ? 'border-[#C2410C] bg-[#C2410C]/15 text-[#C2410C] dark:border-[#EA580C] dark:text-[#EA580C]'
                : idx < step
                ? 'border-[#15803D]/40 text-[#15803D] dark:border-[#22C55E]/40 dark:text-[#22C55E]'
                : 'border-[#E6DFD3] dark:border-[#312B26] text-[#57534E] dark:text-[#A8A29E]'
            }`}
          >
            {idx + 1}. {label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-lg border border-[#B91C1C]/40 dark:border-[#EF4444]/40 bg-[#B91C1C]/10 p-3 text-sm text-[#B91C1C] dark:text-[#EF4444]">
          {error}
        </div>
      )}

      {/* Wizard Form Surface */}
      <div className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-6 space-y-5">
        {step === 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="block space-y-1.5 text-xs font-medium">
              <span>Conference Name</span>
              <input value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm" />
            </label>
            <label className="block space-y-1.5 text-xs font-medium">
              <span>Organization Name</span>
              <input value={organization} onChange={(e) => setOrganization(e.target.value)} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm" />
            </label>
            <label className="block space-y-1.5 text-xs font-medium">
              <span>Category</span>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#191614] px-3 py-2 text-sm">
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1.5 text-xs font-medium">
              <span>Event Format</span>
              <select value={format} onChange={(e) => setFormat(e.target.value as 'In-person' | 'Virtual' | 'Hybrid')} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#191614] px-3 py-2 text-sm">
                <option value="In-person">In-person</option>
                <option value="Virtual">Virtual</option>
                <option value="Hybrid">Hybrid</option>
              </select>
            </label>
            <label className="block space-y-1.5 text-xs font-medium">
              <span>Conference Theme</span>
              <input value={theme} onChange={(e) => setTheme(e.target.value)} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm" />
            </label>
            <label className="block space-y-1.5 text-xs font-medium">
              <span>Target Audience & Industry</span>
              <input value={`${targetAudience} · ${industry}`} onChange={(e) => setTargetAudience(e.target.value)} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm" />
            </label>
            <label className="md:col-span-2 block space-y-1.5 text-xs font-medium">
              <span>Event Description</span>
              <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm" />
            </label>
          </div>
        )}

        {step === 1 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="block space-y-1.5 text-xs font-medium">
              <span>Start Date</span>
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm font-mono-num" />
            </label>
            <label className="block space-y-1.5 text-xs font-medium">
              <span>End Date</span>
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm font-mono-num" />
            </label>
            <label className="block space-y-1.5 text-xs font-medium">
              <span>Timezone</span>
              <input value={timezone} onChange={(e) => setTimezone(e.target.value)} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm" />
            </label>
            <label className="block space-y-1.5 text-xs font-medium">
              <span>Daily Start Time</span>
              <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm font-mono-num" />
            </label>
            <label className="block space-y-1.5 text-xs font-medium">
              <span>Daily End Time</span>
              <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm font-mono-num" />
            </label>
            <label className="block space-y-1.5 text-xs font-medium">
              <span>Registration Opening</span>
              <input type="date" value={regOpenDate} onChange={(e) => setRegOpenDate(e.target.value)} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm font-mono-num" />
            </label>
            <label className="block space-y-1.5 text-xs font-medium">
              <span>Registration Closing</span>
              <input type="date" value={regCloseDate} onChange={(e) => setRegCloseDate(e.target.value)} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm font-mono-num" />
            </label>
            <label className="block space-y-1.5 text-xs font-medium">
              <span>Speaker Submission Deadline</span>
              <input type="date" value={speakerDeadline} onChange={(e) => setSpeakerDeadline(e.target.value)} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm font-mono-num" />
            </label>
            <label className="block space-y-1.5 text-xs font-medium">
              <span>Agenda Publication Deadline</span>
              <input type="date" value={agendaDeadline} onChange={(e) => setAgendaDeadline(e.target.value)} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm font-mono-num" />
            </label>
          </div>
        )}

        {step === 2 && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <label className="block space-y-1.5 text-xs font-medium">
              <span>Expected Attendees</span>
              <input type="number" min={1} value={expectedAttendees} onChange={(e) => setExpectedAttendees(Number(e.target.value))} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm font-mono-num" />
            </label>
            <label className="block space-y-1.5 text-xs font-medium">
              <span>Max Registration Capacity</span>
              <input type="number" min={1} value={maxRegistrationCapacity} onChange={(e) => setMaxRegistrationCapacity(Number(e.target.value))} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm font-mono-num" />
            </label>
            <label className="block space-y-1.5 text-xs font-medium">
              <span>Registration Type</span>
              <select value={registrationType} onChange={(e) => setRegistrationType(e.target.value as 'Free' | 'Paid' | 'Invitation-only' | 'Mixed')} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#191614] px-3 py-2 text-sm">
                <option value="Free">Free</option>
                <option value="Paid">Paid</option>
                <option value="Invitation-only">Invitation-only</option>
                <option value="Mixed">Mixed</option>
              </select>
            </label>
            <label className="block space-y-1.5 text-xs font-medium">
              <span>VIP Quota</span>
              <input type="number" min={0} value={vipCount} onChange={(e) => setVipCount(Number(e.target.value))} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm font-mono-num" />
            </label>
            <label className="block space-y-1.5 text-xs font-medium">
              <span>General Quota</span>
              <input type="number" min={0} value={generalCount} onChange={(e) => setGeneralCount(Number(e.target.value))} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm font-mono-num" />
            </label>
            <label className="block space-y-1.5 text-xs font-medium">
              <span>Student Quota</span>
              <input type="number" min={0} value={studentCount} onChange={(e) => setStudentCount(Number(e.target.value))} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm font-mono-num" />
            </label>
            <label className="block space-y-1.5 text-xs font-medium">
              <span>Speaker Quota</span>
              <input type="number" min={0} value={speakerAttendeeCount} onChange={(e) => setSpeakerAttendeeCount(Number(e.target.value))} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm font-mono-num" />
            </label>
            <label className="block space-y-1.5 text-xs font-medium">
              <span>Staff & Volunteer Count</span>
              <input type="number" min={0} value={staffCount} onChange={(e) => setStaffCount(Number(e.target.value))} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm font-mono-num" />
            </label>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              <label className="block space-y-1.5 text-xs font-medium">
                <span>Expected Total Speakers</span>
                <input type="number" min={1} value={totalSpeakers} onChange={(e) => setTotalSpeakers(Number(e.target.value))} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm font-mono-num" />
              </label>
              <label className="block space-y-1.5 text-xs font-medium">
                <span>Keynote Speakers</span>
                <input type="number" min={0} value={keynoteSpeakers} onChange={(e) => setKeynoteSpeakers(Number(e.target.value))} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm font-mono-num" />
              </label>
              <label className="block space-y-1.5 text-xs font-medium">
                <span>Guest Speakers</span>
                <input type="number" min={0} value={guestSpeakers} onChange={(e) => setGuestSpeakers(Number(e.target.value))} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm font-mono-num" />
              </label>
              <label className="block space-y-1.5 text-xs font-medium">
                <span>Panelists</span>
                <input type="number" min={0} value={panelists} onChange={(e) => setPanelists(Number(e.target.value))} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm font-mono-num" />
              </label>
              <label className="block space-y-1.5 text-xs font-medium">
                <span>Workshop Instructors</span>
                <input type="number" min={0} value={workshopInstructors} onChange={(e) => setWorkshopInstructors(Number(e.target.value))} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm font-mono-num" />
              </label>
              <label className="block space-y-1.5 text-xs font-medium">
                <span>Default Session Duration (min)</span>
                <input type="number" min={15} max={240} value={defaultSessionDuration} onChange={(e) => setDefaultSessionDuration(Number(e.target.value))} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm font-mono-num" />
              </label>
            </div>

            <div className="border-t border-[#E6DFD3] dark:border-[#312B26] pt-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-xs font-semibold">Optional: Add Known Speakers (Marked Invited — never auto-confirmed)</div>
                <label className="cursor-pointer text-xs font-medium text-[#C2410C] dark:text-[#EA580C] hover:underline">
                  Import CSV
                  <input type="file" accept=".csv" onChange={handleImportSpeakerCsv} className="hidden" />
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <input placeholder="Full name" value={newSpkName} onChange={(e) => setNewSpkName(e.target.value)} className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-1.5 text-xs" />
                <input placeholder="Email" value={newSpkEmail} onChange={(e) => setNewSpkEmail(e.target.value)} className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-1.5 text-xs" />
                <input placeholder="Organization" value={newSpkOrg} onChange={(e) => setNewSpkOrg(e.target.value)} className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-1.5 text-xs" />
                <button
                  type="button"
                  onClick={() => {
                    if (!newSpkName.trim()) return;
                    setKnownSpeakers((p) => [...p, { name: newSpkName, email: newSpkEmail || 'speaker@pending.local', organization: newSpkOrg || 'Invited Org', role: 'Guest' }]);
                    setNewSpkName('');
                    setNewSpkEmail('');
                    setNewSpkOrg('');
                  }}
                  className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Speaker
                </button>
              </div>
              {knownSpeakers.length > 0 && (
                <div className="text-xs text-[#57534E] dark:text-[#A8A29E] space-y-1">
                  {knownSpeakers.map((s, idx) => (
                    <div key={idx} className="flex items-center justify-between py-1 border-b border-[#E6DFD3] dark:border-[#312B26]">
                      <span>{s.name} · {s.organization} · {s.email}</span>
                      <button type="button" onClick={() => setKnownSpeakers((p) => p.filter((_, i) => i !== idx))} className="text-[#B91C1C] dark:text-[#EF4444]">
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="text-sm font-medium">Configured Session Tracks ({trackNames.length})</div>
              <button
                type="button"
                onClick={suggestMoreTracks}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#0F766E]/50 dark:border-[#14B8A6]/50 px-3 py-1.5 text-xs font-medium text-[#0F766E] dark:text-[#14B8A6] hover:bg-[#0F766E]/10"
              >
                <Sparkles className="h-3.5 w-3.5" /> Suggest Track
              </button>
            </div>

            <div className="flex gap-2">
              <input
                value={newTrack}
                onChange={(e) => setNewTrack(e.target.value)}
                placeholder="Add track name..."
                className="flex-1 rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newTrack.trim()) return;
                  setTrackNames((p) => [...p, newTrack.trim()]);
                  setNewTrack('');
                }}
                className="rounded-lg bg-[#C2410C] hover:bg-[#9A3412] px-4 py-2 text-xs font-semibold text-white"
              >
                Add Track
              </button>
            </div>

            <div className="divide-y divide-[#E6DFD3] dark:divide-[#312B26]">
              {trackNames.map((t, i) => (
                <div key={`${t}-${i}`} className="flex items-center justify-between py-2.5 text-sm">
                  <span>{i + 1}. {t}</span>
                  <button
                    type="button"
                    onClick={() => trackNames.length > 1 && setTrackNames((p) => p.filter((_, idx) => idx !== i))}
                    className="text-[#B91C1C] dark:text-[#EF4444] p-1"
                    aria-label={`Remove ${t}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="block space-y-1.5 text-xs font-medium">
              <span>Venue Name</span>
              <input value={venueName} onChange={(e) => setVenueName(e.target.value)} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm" />
            </label>
            <label className="block space-y-1.5 text-xs font-medium md:col-span-2">
              <span>Venue Address</span>
              <input value={venueAddress} onChange={(e) => setVenueAddress(e.target.value)} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm" />
            </label>
            <label className="block space-y-1.5 text-xs font-medium">
              <span>Total Venue Capacity</span>
              <input type="number" min={10} value={venueCapacity} onChange={(e) => setVenueCapacity(Number(e.target.value))} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm font-mono-num" />
            </label>
            <label className="block space-y-1.5 text-xs font-medium">
              <span>Auditoriums</span>
              <input type="number" min={0} value={auditoriums} onChange={(e) => setAuditoriums(Number(e.target.value))} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm font-mono-num" />
            </label>
            <label className="block space-y-1.5 text-xs font-medium">
              <span>Conference Rooms</span>
              <input type="number" min={0} value={conferenceRooms} onChange={(e) => setConferenceRooms(Number(e.target.value))} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm font-mono-num" />
            </label>
            <label className="block space-y-1.5 text-xs font-medium">
              <span>Workshop Rooms</span>
              <input type="number" min={0} value={workshopRooms} onChange={(e) => setWorkshopRooms(Number(e.target.value))} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm font-mono-num" />
            </label>
            <label className="block space-y-1.5 text-xs font-medium">
              <span>Breakout Rooms</span>
              <input type="number" min={0} value={breakoutRooms} onChange={(e) => setBreakoutRooms(Number(e.target.value))} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm font-mono-num" />
            </label>
            <label className="block space-y-1.5 text-xs font-medium">
              <span>Internet Bandwidth (Mbps)</span>
              <input type="number" min={0} value={internetMbps} onChange={(e) => setInternetMbps(Number(e.target.value))} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm font-mono-num" />
            </label>
            <div className="md:col-span-3 space-y-2 text-xs">
              <div className="font-medium">Available Room Equipment</div>
              <div className="flex flex-wrap gap-3">
                {['Projector', 'Microphone', 'Sound System', 'Video Conferencing', 'Whiteboard', 'Internet', 'Recording Equipment', 'Hybrid Livestream'].map((item) => {
                  const checked = equipment.includes(item);
                  return (
                    <label key={item} className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setEquipment((prev) => (checked ? prev.filter((x) => x !== item) : [...prev, item]))
                        }
                      />
                      <span>{item}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {step === 6 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="block space-y-1.5 text-xs font-medium">
              <span>Total Conference Budget</span>
              <input type="number" min={0} value={totalBudget} onChange={(e) => setTotalBudget(Number(e.target.value))} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm font-mono-num" />
            </label>
            <label className="block space-y-1.5 text-xs font-medium">
              <span>Currency</span>
              <select value={currency} onChange={(e) => setCurrency(e.target.value as CurrencyCode)} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#191614] px-3 py-2 text-sm">
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
              </select>
            </label>
            <p className="md:col-span-2 text-xs text-[#57534E] dark:text-[#A8A29E]">
              Workhorse Agent will propose category allocations (Venue, Catering, AV, Speaker Travel, Marketing, Contingency Reserve) while backend deterministic rules verify zero overspending.
            </p>
          </div>
        )}

        {step === 7 && (
          <div className="space-y-3">
            <label className="block space-y-1.5 text-xs font-medium">
              <span>Additional Organizer Instructions</span>
              <textarea
                rows={5}
                value={additionalInstructions}
                onChange={(e) => setAdditionalInstructions(e.target.value)}
                className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm"
                placeholder="Describe keynotes, workshops, networking activities, accessibility needs, or scheduling priorities..."
              />
            </label>
          </div>
        )}

        {step === 8 && (
          <div className="space-y-4">
            <h2 className="font-display text-lg font-semibold">Review Conference Specification</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] p-4 space-y-1">
                <div className="flex justify-between">
                  <span className="font-semibold">Event & Dates</span>
                  <button type="button" onClick={() => setStep(0)} className="text-[#C2410C] dark:text-[#EA580C] hover:underline">Edit</button>
                </div>
                <div>{name} · {organization}</div>
                <div className="font-mono-num">{startDate} to {endDate} ({timezone})</div>
                <div>{format} · {category}</div>
              </div>

              <div className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] p-4 space-y-1">
                <div className="flex justify-between">
                  <span className="font-semibold">Capacity & Speakers</span>
                  <button type="button" onClick={() => setStep(2)} className="text-[#C2410C] dark:text-[#EA580C] hover:underline">Edit</button>
                </div>
                <div className="font-mono-num">{expectedAttendees} expected · {venueCapacity} venue capacity</div>
                <div className="font-mono-num">{totalSpeakers} speakers ({keynoteSpeakers} keynotes)</div>
                <div>{knownSpeakers.length} known speakers imported</div>
              </div>

              <div className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] p-4 space-y-1">
                <div className="flex justify-between">
                  <span className="font-semibold">Tracks & Rooms</span>
                  <button type="button" onClick={() => setStep(4)} className="text-[#C2410C] dark:text-[#EA580C] hover:underline">Edit</button>
                </div>
                <div>Tracks: {trackNames.join(', ')}</div>
                <div>{venueName} · {auditoriums} auditorium(s), {conferenceRooms} halls, {workshopRooms} labs</div>
              </div>

              <div className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] p-4 space-y-1">
                <div className="flex justify-between">
                  <span className="font-semibold">Budget & Directives</span>
                  <button type="button" onClick={() => setStep(6)} className="text-[#C2410C] dark:text-[#EA580C] hover:underline">Edit</button>
                </div>
                <div className="font-mono-num">{currency} {totalBudget.toLocaleString()}</div>
                <div className="line-clamp-2 text-[#57534E] dark:text-[#A8A29E]">{additionalInstructions}</div>
              </div>
            </div>
          </div>
        )}

        {/* Navigation Footer */}
        <div className="flex items-center justify-between pt-4 border-t border-[#E6DFD3] dark:border-[#312B26]">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DFD3] dark:border-[#312B26] px-4 py-2 text-xs font-medium disabled:opacity-40"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back
          </button>

          {step < STEPS.length - 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#C2410C] px-5 py-2 text-xs font-semibold text-white hover:bg-[#9A3412]"
            >
              Next <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={handleGenerate}
              className="inline-flex items-center gap-2 rounded-lg bg-[#15803D] dark:bg-[#16A34A] px-6 py-2.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60"
            >
              <Check className="h-4 w-4" />
              {submitting ? 'Running 3-Agent Orchestration...' : 'Generate Conference Plan with AI'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
