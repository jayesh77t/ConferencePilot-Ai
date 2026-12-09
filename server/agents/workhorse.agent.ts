import { z } from 'zod';
import type { ConferenceEvent, Room, Speaker, Track } from '../../src/shared/types.ts';
import { executeStructuredAgentPrompt, sanitizeUserPromptBlock, type ProviderMode } from '../services/aiProvider.ts';

export const WorkhorseBudgetItemSchema = z.object({
  category: z.string(),
  department: z.string(),
  percentage: z.number().min(0).max(100),
  description: z.string(),
});

export const WorkhorseSessionPlanSchema = z.object({
  title: z.string(),
  description: z.string(),
  sessionType: z.enum([
    'Opening Keynote',
    'Closing Keynote',
    'Technical Talk',
    'Panel Discussion',
    'Fireside Chat',
    'Networking',
    'Break',
    'Meal',
    'Registration',
    'Q&A',
  ]),
  trackIndex: z.number().int().min(0),
  dayOffset: z.number().int().min(0),
  startHour: z.string(),
  durationMinutes: z.number().int().min(15).max(180),
  expectedRatio: z.number().min(0.05).max(1),
});

export const WorkhorseOutputSchema = z.object({
  sessionBlueprints: z.array(WorkhorseSessionPlanSchema).min(3),
  budgetBlueprints: z.array(WorkhorseBudgetItemSchema).min(4),
  cateringNote: z.string(),
  technicalNote: z.string(),
});

export type WorkhorseOutput = z.infer<typeof WorkhorseOutputSchema>;

const WORKHORSE_SYSTEM_PROMPT = `You are WORKHORSE, Chief Conference Execution Planner for ConferencePilot AI.
Produce structured JSON blueprints for sessions and percentage-based budget allocations (the backend will compute exact currency totals and verify room/speaker non-overlap).
Return ONLY valid JSON:
{
  "sessionBlueprints": [{ "title": string, "description": string, "sessionType": "Opening Keynote"|"Closing Keynote"|"Technical Talk"|"Panel Discussion"|"Fireside Chat"|"Networking"|"Break"|"Meal"|"Registration"|"Q&A", "trackIndex": number, "dayOffset": number, "startHour": "HH:MM", "durationMinutes": number, "expectedRatio": number }],
  "budgetBlueprints": [{ "category": string, "department": string, "percentage": number, "description": string }],
  "cateringNote": string,
  "technicalNote": string
}`;

export async function runWorkhorseAgent(
  event: ConferenceEvent,
  tracks: Track[],
  _speakers: Speaker[],
  _rooms: Room[],
  directives: string,
  preferredMode?: ProviderMode
): Promise<{ output: WorkhorseOutput; providerUsed: ProviderMode }> {
  const safeDir = sanitizeUserPromptBlock(directives, 1000);
  const prompt = JSON.stringify({
    name: event.name,
    category: event.category,
    format: event.format,
    days: event.duration,
    trackCount: tracks.length,
    trackNames: tracks.map((t) => t.name),
    expectedAttendees: event.expected_attendees,
    directives: safeDir,
  });

  const aiResult = await executeStructuredAgentPrompt(WORKHORSE_SYSTEM_PROMPT, prompt, WorkhorseOutputSchema, preferredMode);
  if (aiResult) {
    return { output: aiResult.data, providerUsed: aiResult.providerUsed };
  }

  // Deterministic structured execution plan
  const sessionBlueprints: WorkhorseOutput['sessionBlueprints'] = [
    {
      title: 'Delegate Registration & Welcome Coffee',
      description: 'Main concourse check-in and digital badge pickup.',
      sessionType: 'Registration',
      trackIndex: 0,
      dayOffset: 0,
      startHour: '08:30',
      durationMinutes: 45,
      expectedRatio: 0.9,
    },
    {
      title: `Opening Keynote: The Future of ${event.category}`,
      description: `Executive opening address setting the strategic vision for ${event.name}.`,
      sessionType: 'Opening Keynote',
      trackIndex: 0,
      dayOffset: 0,
      startHour: '09:15',
      durationMinutes: 60,
      expectedRatio: 0.92,
    },
  ];

  const blocks = ['10:30', '11:30', '14:00', '15:00'];
  const types: Array<WorkhorseOutput['sessionBlueprints'][number]['sessionType']> = [
    'Technical Talk',
    'Panel Discussion',
    'Technical Talk',
    'Fireside Chat',
  ];

  const totalDays = Math.max(1, event.duration);
  for (let d = 0; d < totalDays; d++) {
    for (let b = 0; b < blocks.length; b++) {
      for (let t = 0; t < tracks.length; t++) {
        const trackName = tracks[t]?.name ?? `Track ${t + 1}`;
        sessionBlueprints.push({
          title: `${trackName}: Session ${d + 1}.${b + 1}`,
          description: `Deep-dive ${types[b].toLowerCase()} exploring practical architectures in ${trackName}.`,
          sessionType: types[b],
          trackIndex: t,
          dayOffset: d,
          startHour: blocks[b],
          durationMinutes: event.configuration_json.defaultSessionDuration || 45,
          expectedRatio: Math.min(0.32, 1 / Math.max(1, tracks.length) + 0.05),
        });
      }
    }
    sessionBlueprints.push({
      title: `Day ${d + 1} Networking Lunch`,
      description: 'Catered dining and peer roundtables.',
      sessionType: 'Meal',
      trackIndex: 0,
      dayOffset: d,
      startHour: '12:30',
      durationMinutes: 60,
      expectedRatio: 0.9,
    });
  }

  sessionBlueprints.push({
    title: `Closing Keynote & ${event.category} Outlook`,
    description: 'Closing synthesis, takeaways, and executive networking.',
    sessionType: 'Closing Keynote',
    trackIndex: 0,
    dayOffset: totalDays - 1,
    startHour: '16:15',
    durationMinutes: 45,
    expectedRatio: 0.85,
  });

  const budgetBlueprints: WorkhorseOutput['budgetBlueprints'] = [
    { category: 'Venue Rental', department: 'Venue', percentage: 22, description: 'Main stage, parallel halls, and workshop labs' },
    { category: 'Catering & Beverages', department: 'Catering', percentage: 20, description: 'Meals, coffee breaks, and networking refreshments' },
    { category: 'Audio/Video & Livestream', department: 'Technical operations', percentage: 12, description: 'Stage AV, microphones, and hybrid broadcast rig' },
    { category: 'Speaker Travel & Honorariums', department: 'Speakers', percentage: 11, description: 'Speaker flights, local transport, and honorariums' },
    { category: 'Accommodation', department: 'Accommodation', percentage: 8, description: 'Hotel room blocks for visiting speakers' },
    { category: 'Marketing & Outreach', department: 'Marketing', percentage: 7, description: 'Event promotion, signage, and attendee collateral' },
    { category: 'Workshops & Lab Materials', department: 'Workshops', percentage: 5, description: 'Lab workbooks, sandboxes, and technical supplies' },
    { category: 'Staff & Volunteers', department: 'Volunteers', percentage: 4, description: 'On-site coordinators, ushers, and medical standby' },
    { category: 'Contingency Reserve', department: 'Finance', percentage: 7, description: 'Protected emergency reserve for schedule or vendor changes' },
  ];

  return {
    providerUsed: 'demo',
    output: {
      sessionBlueprints,
      budgetBlueprints,
      cateringNote: `Prepared meal capacity for ${event.expected_attendees} delegates plus ${event.configuration_json.attendeeBreakdown.staff} crew.`,
      technicalNote: `Configured ${event.format} AV and redundant uplink for ${tracks.length} parallel tracks.`,
    },
  };
}
