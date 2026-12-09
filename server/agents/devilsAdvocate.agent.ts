import { z } from 'zod';
import type { ValidationReport } from '../../src/shared/types.ts';
import { executeStructuredAgentPrompt, type ProviderMode } from '../services/aiProvider.ts';

export const DevilsAdvocateAuditSchema = z.object({
  auditorSummary: z.string(),
  operationalRisks: z.array(
    z.object({
      category: z.enum(['Speaker', 'Room', 'Track', 'Capacity', 'Budget', 'Operational']),
      severity: z.enum(['High', 'Medium', 'Low']),
      description: z.string(),
      recommendedAction: z.string(),
    })
  ),
});

export type DevilsAdvocateAuditOutput = z.infer<typeof DevilsAdvocateAuditSchema>;

const DEVILS_ADVOCATE_SYSTEM_PROMPT = `You are DEVIL'S ADVOCATE, Independent Conference Auditor for ConferencePilot AI.
Challenge operational assumptions and highlight subtle logistical risks (AV redundancy, check-in queues, speaker confirmation lead times, break buffers).
Return ONLY valid JSON:
{
  "auditorSummary": string,
  "operationalRisks": [{ "category": "Speaker"|"Room"|"Track"|"Capacity"|"Budget"|"Operational", "severity": "High"|"Medium"|"Low", "description": string, "recommendedAction": string }]
}`;

export async function runDevilsAdvocateAgent(
  validationReport: ValidationReport,
  eventFormat: string,
  expectedAttendees: number,
  preferredMode?: ProviderMode
): Promise<{ output: DevilsAdvocateAuditOutput; providerUsed: ProviderMode }> {
  const summaryPayload = JSON.stringify({
    deterministicDecision: validationReport.decision,
    deterministicCounts: validationReport.summary,
    topConflicts: validationReport.conflicts.slice(0, 6).map((c) => ({
      category: c.category,
      severity: c.severity,
      description: c.description,
    })),
    budgetUtilizationPercent: validationReport.budgetSummary.utilizationPercent,
    overBudget: validationReport.budgetSummary.overBudget,
    eventFormat,
    expectedAttendees,
  });

  const aiResult = await executeStructuredAgentPrompt(
    DEVILS_ADVOCATE_SYSTEM_PROMPT,
    summaryPayload,
    DevilsAdvocateAuditSchema,
    preferredMode
  );

  if (aiResult) {
    return { output: aiResult.data, providerUsed: aiResult.providerUsed };
  }

  const operationalRisks: DevilsAdvocateAuditOutput['operationalRisks'] = [];
  if (expectedAttendees >= 500) {
    operationalRisks.push({
      category: 'Operational',
      severity: 'Low',
      description: `Morning check-in peak for ${expectedAttendees} attendees requires staggered registration counters.`,
      recommendedAction: 'Deploy at least 1 QR badge kiosk per 150 attendees starting 45 minutes prior.',
    });
  }

  if (validationReport.decision === 'REJECTED_NEEDS_REVISION') {
    return {
      providerUsed: 'demo',
      output: {
        auditorSummary: `Rejected plan: ${validationReport.summary.critical} critical constraint violation(s) must be resolved by Workhorse before approval.`,
        operationalRisks,
      },
    };
  }

  return {
    providerUsed: 'demo',
    output: {
      auditorSummary:
        validationReport.summary.total === 0
          ? 'Independent audit verified: all speaker, room, capacity, and budget invariants are satisfied.'
          : `Audit completed with ${validationReport.summary.total} advisory item(s) and zero hard scheduling conflicts.`,
      operationalRisks,
    },
  };
}
