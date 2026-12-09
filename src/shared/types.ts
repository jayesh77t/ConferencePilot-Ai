import { z } from 'zod';

export type AgentType = 'mastermind' | 'workhorse' | 'devils_advocate';
export type ProviderMode = 'groq' | 'grok' | 'gemini' | 'demo';
export type MissionStatus =
  | 'Thinking'
  | 'Planning'
  | 'Reviewing'
  | 'Executing'
  | 'Verifying'
  | 'Completed'
  | 'Needs Approval'
  | 'Failed';
export type MissionComplexity = 'direct' | 'standard' | 'complex';
export type ValidationDecision = 'APPROVED' | 'APPROVED_WITH_WARNINGS' | 'REJECTED_NEEDS_REVISION' | 'PENDING';
export type RiskSeverity = 'Critical' | 'High' | 'Medium' | 'Low';
export type SpeakerConfirmationStatus = 'Invited' | 'Pending' | 'Confirmed' | 'Declined';
export type TaskStatus = 'Not Started' | 'In Progress' | 'Completed' | 'Blocked';
export type CurrencyCode = 'INR' | 'USD';

export interface ConferenceConfig {
  organizationName: string;
  theme?: string;
  targetAudience?: string;
  industry?: string;
  startTime: string;
  endTime: string;
  registrationOpenDate?: string;
  registrationCloseDate?: string;
  speakerSubmissionDeadline?: string;
  agendaPublicationDeadline?: string;
  maxRegistrationCapacity: number;
  attendeeBreakdown: {
    vip: number;
    general: number;
    student: number;
    speaker: number;
    staff: number;
  };
  registrationType: 'Free' | 'Paid' | 'Invitation-only' | 'Mixed';
  speakerCounts: {
    total: number;
    keynote: number;
    guest: number;
    panelist: number;
    workshopInstructor: number;
  };
  defaultSessionDuration: number;
  trackNames: string[];
  venueAddress?: string;
  roomSummary: {
    conferenceRooms: number;
    auditoriums: number;
    workshopRooms: number;
    mainStage: boolean;
    breakoutRooms: number;
    networkingArea: boolean;
    diningArea: boolean;
    accessibility: string[];
    equipment: string[];
    internetMbps: number;
  };
  budgetOverrides: Record<string, number>;
  additionalInstructions: string;
  publicRegistrationFields?: string[];
}

export interface ConferenceEvent {
  id: string;
  name: string;
  organization: string;
  description: string;
  category: string;
  format: 'In-person' | 'Virtual' | 'Hybrid';
  start_date: string;
  end_date: string;
  timezone: string;
  duration: number;
  expected_attendees: number;
  total_budget: number;
  currency: CurrencyCode;
  venue_name: string;
  venue_capacity: number;
  configuration_json: ConferenceConfig;
  status: 'Draft' | 'Planning' | 'Needs Revision' | 'Approved';
  validation_status: ValidationDecision;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
}

export interface Track {
  id: string;
  event_id: string;
  name: string;
  description: string;
  category: string;
  coordinator: string;
  status: 'Active' | 'Draft' | 'Archived';
  expected_attendees: number;
}

export interface Speaker {
  id: string;
  event_id: string;
  name: string;
  designation: string;
  organization: string;
  biography: string;
  email: string;
  profile_image_url?: string;
  role_type: 'Keynote' | 'Guest' | 'Panelist' | 'Workshop Instructor';
  expertise_json: string[];
  availability_json: {
    days: string[];
    start_time: string;
    end_time: string;
  };
  preferred_duration: number;
  travel_requirements: string;
  accommodation_requirements: string;
  confirmation_status: SpeakerConfirmationStatus;
}

export interface Room {
  id: string;
  event_id: string;
  name: string;
  room_type: 'Auditorium' | 'Conference Room' | 'Workshop Room' | 'Breakout Room' | 'Virtual Stage' | 'Networking Lounge';
  capacity: number;
  equipment_json: string[];
  accessibility_json: string[];
  availability_json: {
    start_time: string;
    end_time: string;
    available_days: string[];
  };
}

export interface Session {
  id: string;
  event_id: string;
  track_id: string | null;
  speaker_id: string | null;
  room_id: string | null;
  title: string;
  description: string;
  session_type: 'Opening Keynote' | 'Closing Keynote' | 'Technical Talk' | 'Panel Discussion' | 'Workshop' | 'Fireside Chat' | 'Networking' | 'Break' | 'Meal' | 'Registration' | 'Q&A';
  start_time: string;
  end_time: string;
  expected_attendees: number;
  status: 'Scheduled' | 'Draft' | 'Conflict' | 'Cancelled';
}

export interface Workshop {
  id: string;
  event_id: string;
  title: string;
  description: string;
  topic: string;
  instructor_id: string | null;
  room_id: string | null;
  track_id: string | null;
  start_time: string;
  end_time: string;
  capacity: number;
  registered_count: number;
  required_materials: string;
  prerequisites: string;
}

export interface Attendee {
  id: string;
  event_id: string;
  name: string;
  email: string;
  category: 'General' | 'VIP' | 'Student' | 'Speaker' | 'Sponsor' | 'Media' | 'Staff';
  registration_status: 'Confirmed' | 'Waitlisted' | 'Cancelled';
  check_in_status: 'Not Checked In' | 'Checked In';
  ticket_type: string;
  is_demo: boolean;
  created_at: string;
}

export interface RegistrationCategory {
  id: string;
  event_id: string;
  category_name: 'General' | 'VIP' | 'Student' | 'Speaker' | 'Sponsor' | 'Media' | 'Staff';
  capacity: number;
  registered_count: number;
  waitlist_limit: number;
}

export interface BudgetAllocation {
  id: string;
  event_id: string;
  category: string;
  department: string;
  estimated_amount: number;
  actual_amount: number;
  description: string;
}

export interface Expense {
  id: string;
  event_id: string;
  category: string;
  amount: number;
  description: string;
  expense_date: string;
}

export interface Task {
  id: string;
  event_id: string;
  title: string;
  description: string;
  department: string;
  assigned_role: string;
  priority: RiskSeverity;
  status: TaskStatus;
  due_date: string;
  dependencies_json: string[];
  notes: string;
}

export interface Risk {
  id: string;
  event_id: string;
  category: 'Speaker' | 'Room' | 'Track' | 'Capacity' | 'Budget' | 'Operational';
  severity: RiskSeverity;
  description: string;
  explanation: string;
  affected_resource: string;
  recommended_action: string;
  responsible_agent: AgentType;
  status: 'Open' | 'Resolved' | 'Acknowledged';
  created_at: string;
}

export interface AgentRecord {
  id: string;
  event_id: string;
  agent_type: AgentType;
  status: 'Idle' | 'Running' | 'Completed' | 'Error';
  current_task: string;
  started_at: string | null;
  completed_at: string | null;
}

export interface AgentRun {
  id: string;
  event_id: string;
  agent_id: string;
  agent_type?: AgentType;
  run_number: number;
  input_json: Record<string, unknown>;
  output_json: Record<string, unknown>;
  status: 'Running' | 'Completed' | 'Failed';
  error_message: string | null;
  created_at: string;
}

export interface AgentMessage {
  id: string;
  event_id: string;
  sender_agent: AgentType | 'orchestrator';
  receiver_agent: AgentType | 'orchestrator';
  message_type: 'DELEGATION' | 'EXECUTION' | 'AUDIT_REJECT' | 'AUDIT_PASS' | 'CORRECTION' | 'SYSTEM';
  message_json: {
    summary: string;
    details?: string;
    cycle?: number;
    affectedIds?: string[];
    executionMode?: ProviderMode;
  };
  created_at: string;
}

export interface MissionTimelineEntry {
  id: string;
  phase: MissionStatus;
  agent: AgentType | 'orchestrator' | 'system';
  title: string;
  detail: string;
  timestamp: string;
}

export interface ToolExecutionRecord {
  id: string;
  mission_id: string;
  event_id: string;
  agent_type: AgentType;
  tool_name: string;
  args_json: Record<string, unknown>;
  result_json: Record<string, unknown>;
  status: 'success' | 'paused' | 'blocked' | 'failed';
  error_message: string | null;
  rows_affected: number;
  created_at: string;
}

export interface AgentApprovalRecord {
  id: string;
  mission_id: string;
  event_id: string;
  agent_type: AgentType;
  tool_name: string;
  args_json: Record<string, unknown>;
  impact_summary: string;
  risk_assessment: string;
  status: 'pending' | 'approved' | 'rejected';
  decision_note: string | null;
  created_at: string;
  resolved_at: string | null;
}

export interface AgentMission {
  id: string;
  event_id: string;
  objective: string;
  problem_identified: string;
  complexity: MissionComplexity;
  status: MissionStatus;
  provider_used: ProviderMode;
  plan_json: {
    summary: string;
    steps: string[];
    assignedAgents: AgentType[];
    constraints: string[];
    devilsAdvocateReview?: {
      approved: boolean;
      risks: string[];
      recommendations: string[];
    };
  };
  timeline_json: MissionTimelineEntry[];
  completion_report: string | null;
  error_message: string | null;
  created_at: string;
  updated_at: string;
  toolExecutions?: ToolExecutionRecord[];
  approvals?: AgentApprovalRecord[];
}

export interface Revision {
  id: string;
  event_id: string;
  revision_number: number;
  changed_section: string;
  previous_value_json: Record<string, unknown>;
  new_value_json: Record<string, unknown>;
  reason: string;
  responsible_agent: AgentType | 'organizer';
  validation_status: ValidationDecision;
  created_at: string;
}

export interface BudgetSummary {
  totalBudget: number;
  allocatedBudget: number;
  actualSpending: number;
  remainingBudget: number;
  contingencyReserve: number;
  overBudget: boolean;
  utilizationPercent: number;
}

export interface ValidationReport {
  decision: ValidationDecision;
  conflicts: Risk[];
  summary: {
    critical: number;
    high: number;
    medium: number;
    low: number;
    total: number;
  };
  budgetSummary: BudgetSummary;
  capacitySummary: {
    venueCapacity: number;
    expectedAttendees: number;
    totalRegistrationCapacity: number;
    registeredCount: number;
    bottlenecks: string[];
  };
}

export interface FullConferencePlan {
  event: ConferenceEvent;
  tracks: Track[];
  speakers: Speaker[];
  rooms: Room[];
  sessions: Session[];
  workshops: Workshop[];
  attendees: Attendee[];
  registrationCategories: RegistrationCategory[];
  budgetAllocations: BudgetAllocation[];
  expenses: Expense[];
  budgetSummary: BudgetSummary;
  tasks: Task[];
  risks: Risk[];
  agents: AgentRecord[];
  agentRuns: AgentRun[];
  agentMessages: AgentMessage[];
  revisions: Revision[];
  validation: ValidationReport;
}

export const CreateEventSchema = z.object({
  name: z.string().min(2).max(160),
  organization: z.string().min(2).max(160),
  description: z.string().min(5).max(3000),
  category: z.string().min(2).max(80),
  format: z.enum(['In-person', 'Virtual', 'Hybrid']),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  timezone: z.string().min(2).max(80),
  expected_attendees: z.number().int().min(1).max(200000),
  total_budget: z.number().min(0).max(1000000000),
  currency: z.enum(['INR', 'USD']).default('INR'),
  venue_name: z.string().min(2).max(160),
  venue_capacity: z.number().int().min(1).max(250000),
  configuration_json: z.object({
    organizationName: z.string().optional().default(''),
    theme: z.string().optional().default(''),
    targetAudience: z.string().optional().default(''),
    industry: z.string().optional().default(''),
    startTime: z.string().default('09:00'),
    endTime: z.string().default('18:00'),
    registrationOpenDate: z.string().optional().default(''),
    registrationCloseDate: z.string().optional().default(''),
    speakerSubmissionDeadline: z.string().optional().default(''),
    agendaPublicationDeadline: z.string().optional().default(''),
    maxRegistrationCapacity: z.number().int().min(1),
    attendeeBreakdown: z.object({
      vip: z.number().int().min(0),
      general: z.number().int().min(0),
      student: z.number().int().min(0),
      speaker: z.number().int().min(0),
      staff: z.number().int().min(0),
    }),
    registrationType: z.enum(['Free', 'Paid', 'Invitation-only', 'Mixed']),
    speakerCounts: z.object({
      total: z.number().int().min(1),
      keynote: z.number().int().min(0),
      guest: z.number().int().min(0),
      panelist: z.number().int().min(0),
      workshopInstructor: z.number().int().min(0),
    }),
    defaultSessionDuration: z.number().int().min(15).max(240),
    trackNames: z.array(z.string().min(1)).min(1),
    venueAddress: z.string().optional().default(''),
    roomSummary: z.object({
      conferenceRooms: z.number().int().min(0),
      auditoriums: z.number().int().min(0),
      workshopRooms: z.number().int().min(0),
      mainStage: z.boolean(),
      breakoutRooms: z.number().int().min(0),
      networkingArea: z.boolean(),
      diningArea: z.boolean(),
      accessibility: z.array(z.string()),
      equipment: z.array(z.string()),
      internetMbps: z.number().min(0),
    }),
    budgetOverrides: z.record(z.string(), z.number().min(0)).default({}),
    additionalInstructions: z.string().max(4000).default(''),
    publicRegistrationFields: z.array(z.string()).optional(),
  }),
});
