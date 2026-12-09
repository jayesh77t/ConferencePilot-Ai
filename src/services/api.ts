import type {
  AgentMission,
  Attendee,
  BudgetAllocation,
  ConferenceEvent,
  FullConferencePlan,
  ProviderMode,
  Risk,
  Room,
  Session,
  Speaker,
  Task,
  Track,
  ValidationReport,
  Workshop,
} from '../shared/types';

export interface ProviderStatusResponse {
  activeMode: ProviderMode;
  groqConfigured: boolean;
  grokConfigured: boolean;
  geminiConfigured: boolean;
  groqModel: string | null;
  grokModel: string | null;
  geminiModel: string;
}

export interface ToolMetadataItem {
  name: string;
  description: string;
  requiresApproval: boolean;
  approvalCategory: string | null;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getProviderStatus: () => requestJson<ProviderStatusResponse>('/api/provider-status'),
  listEvents: () => requestJson<{ events: ConferenceEvent[] }>('/api/events'),
  getEventPlan: (eventId: string) => requestJson<FullConferencePlan>(`/api/events/${eventId}/plan`),
  createEvent: (payload: unknown) =>
    requestJson<FullConferencePlan>('/api/events', { method: 'POST', body: JSON.stringify(payload) }),
  updateEvent: (eventId: string, payload: Partial<ConferenceEvent>) =>
    requestJson<FullConferencePlan>(`/api/events/${eventId}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteEvent: (eventId: string) =>
    requestJson<{ deleted: boolean }>(`/api/events/${eventId}`, { method: 'DELETE' }),

  runPlanning: (eventId: string, options?: { mode?: ProviderMode; injectDemoConflict?: boolean }) =>
    requestJson<{ result: { decision: string; cyclesRun: number; providerUsed: string }; plan: FullConferencePlan }>(
      `/api/events/${eventId}/plan`,
      { method: 'POST', body: JSON.stringify(options ?? {}) }
    ),

  listMissions: (eventId: string) =>
    requestJson<{ missions: AgentMission[]; tools: ToolMetadataItem[] }>(`/api/events/${eventId}/missions`),

  launchMission: (eventId: string, objective: string, mode?: ProviderMode) =>
    requestJson<{ mission: AgentMission; plan: FullConferencePlan }>(`/api/events/${eventId}/missions`, {
      method: 'POST',
      body: JSON.stringify({ objective, mode }),
    }),

  approveMission: (missionId: string, note?: string) =>
    requestJson<{ mission: AgentMission; plan: FullConferencePlan }>(`/api/missions/${missionId}/approve`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    }),

  rejectMission: (missionId: string, note?: string) =>
    requestJson<{ mission: AgentMission; plan: FullConferencePlan }>(`/api/missions/${missionId}/reject`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    }),

  validateEvent: (eventId: string) =>
    requestJson<ValidationReport>(`/api/events/${eventId}/validate`, { method: 'POST' }),

  replanEvent: (
    eventId: string,
    payload: {
      type: 'speaker_unavailable' | 'room_unavailable' | 'increase_attendees' | 'reduce_budget' | 'add_track' | 'custom';
      targetId?: string;
      newValue?: number | string;
      reason: string;
    }
  ) =>
    requestJson<{
      comparison: {
        revisionId: string;
        changedSection: string;
        previousValue: Record<string, unknown>;
        newValue: Record<string, unknown>;
        affectedSessions: string[];
        newRisksCount: number;
        validationStatus: string;
        fixesApplied: string[];
      };
      plan: FullConferencePlan;
    }>(`/api/events/${eventId}/replan`, { method: 'POST', body: JSON.stringify(payload) }),

  // Tracks
  createTrack: (eventId: string, payload: Partial<Track>) =>
    requestJson<Track>(`/api/events/${eventId}/tracks`, { method: 'POST', body: JSON.stringify(payload) }),
  updateTrack: (trackId: string, payload: Partial<Track>) =>
    requestJson<Track>(`/api/tracks/${trackId}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteTrack: (trackId: string) =>
    requestJson<{ deleted: boolean }>(`/api/tracks/${trackId}`, { method: 'DELETE' }),

  // Speakers
  createSpeaker: (eventId: string, payload: Partial<Speaker>) =>
    requestJson<Speaker>(`/api/events/${eventId}/speakers`, { method: 'POST', body: JSON.stringify(payload) }),
  updateSpeaker: (speakerId: string, payload: Partial<Speaker>) =>
    requestJson<Speaker>(`/api/speakers/${speakerId}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteSpeaker: (speakerId: string) =>
    requestJson<{ deleted: boolean }>(`/api/speakers/${speakerId}`, { method: 'DELETE' }),

  // Sessions
  createSession: (eventId: string, payload: Partial<Session>) =>
    requestJson<{ session: Session; validation: ValidationReport }>(`/api/events/${eventId}/sessions`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateSession: (sessionId: string, payload: Partial<Session>) =>
    requestJson<{ session: Session; validation: ValidationReport }>(`/api/sessions/${sessionId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteSession: (sessionId: string) =>
    requestJson<{ deleted: boolean }>(`/api/sessions/${sessionId}`, { method: 'DELETE' }),

  // Rooms
  createRoom: (eventId: string, payload: Partial<Room>) =>
    requestJson<Room>(`/api/events/${eventId}/rooms`, { method: 'POST', body: JSON.stringify(payload) }),
  updateRoom: (roomId: string, payload: Partial<Room>) =>
    requestJson<Room>(`/api/rooms/${roomId}`, { method: 'PUT', body: JSON.stringify(payload) }),

  // Attendees
  createAttendee: (eventId: string, payload: Partial<Attendee>) =>
    requestJson<Attendee>(`/api/events/${eventId}/attendees`, { method: 'POST', body: JSON.stringify(payload) }),
  updateAttendee: (attendeeId: string, payload: Partial<Attendee>) =>
    requestJson<Attendee>(`/api/attendees/${attendeeId}`, { method: 'PUT', body: JSON.stringify(payload) }),

  // Workshops
  createWorkshop: (eventId: string, payload: Partial<Workshop>) =>
    requestJson<{ workshop: Workshop; validation: ValidationReport }>(`/api/events/${eventId}/workshops`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateWorkshop: (workshopId: string, payload: Partial<Workshop>) =>
    requestJson<{ workshop: Workshop; validation: ValidationReport }>(`/api/workshops/${workshopId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  // Budget
  updateBudgetAllocations: (eventId: string, allocations: Partial<BudgetAllocation>[]) =>
    requestJson(`/api/events/${eventId}/budget`, { method: 'PUT', body: JSON.stringify({ allocations }) }),
  addExpense: (eventId: string, payload: { category: string; amount: number; description: string; expense_date: string }) =>
    requestJson(`/api/events/${eventId}/budget/expenses`, { method: 'POST', body: JSON.stringify(payload) }),

  // Tasks
  createTask: (eventId: string, payload: Partial<Task>) =>
    requestJson<Task>(`/api/events/${eventId}/tasks`, { method: 'POST', body: JSON.stringify(payload) }),
  updateTask: (taskId: string, payload: Partial<Task>) =>
    requestJson<Task>(`/api/tasks/${taskId}`, { method: 'PUT', body: JSON.stringify(payload) }),

  // Risks
  updateRiskStatus: (riskId: string, status: Risk['status']) =>
    requestJson<Risk>(`/api/risks/${riskId}`, { method: 'PUT', body: JSON.stringify({ status }) }),
};
