import { AlertTriangle, CheckCircle2, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { useConference } from '../context/ConferenceContext';
import { api } from '../services/api';
import type { Risk } from '../shared/types';

export default function RisksPage() {
  const { plan, activeEventId, refreshPlan, notify } = useConference();
  const [severityFilter, setSeverityFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [validating, setValidating] = useState(false);

  if (!plan) return null;

  const filteredRisks = plan.risks.filter((r) => {
    const mSev = severityFilter === 'All' || r.severity === severityFilter;
    const mCat = categoryFilter === 'All' || r.category === categoryFilter;
    const mStat = statusFilter === 'All' || r.status === statusFilter;
    return mSev && mCat && mStat;
  });

  const handleRevalidate = async () => {
    setValidating(true);
    try {
      const rep = await api.validateEvent(activeEventId);
      await refreshPlan();
      notify(`Validation complete: ${rep.decision} (${rep.summary.critical} critical).`, rep.summary.critical > 0 ? 'warning' : 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Validation failed', 'error');
    } finally {
      setValidating(false);
    }
  };

  const handleRiskStatus = async (riskId: string, status: Risk['status']) => {
    await api.updateRiskStatus(riskId, status);
    await refreshPlan();
    notify(`Risk marked ${status}.`, 'info');
  };

  const criticalCount = plan.risks.filter((r) => r.severity === 'Critical' && r.status === 'Open').length;
  const highCount = plan.risks.filter((r) => r.severity === 'High' && r.status === 'Open').length;
  const resolvedCount = plan.risks.filter((r) => r.status === 'Resolved').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Risk & Validation Center</h1>
          <p className="text-sm text-[#57534E] dark:text-[#A8A29E]">
            Latest audit verdict: <span className="font-mono-num font-semibold text-[#0F766E] dark:text-[#14B8A6]">{plan.validation.decision}</span>
          </p>
        </div>
        <button
          type="button"
          disabled={validating}
          onClick={handleRevalidate}
          className="inline-flex items-center gap-2 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 transition-colors"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {validating ? 'Running Audit...' : 'Run Deterministic Audit'}
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-4">
          <div className="text-xs text-[#57534E] dark:text-[#A8A29E]">Total Tracked Risks</div>
          <div className="mt-1 font-mono-num text-2xl font-bold">{plan.risks.length}</div>
        </div>
        <div className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-4">
          <div className="text-xs text-[#57534E] dark:text-[#A8A29E]">Open Critical</div>
          <div className={`mt-1 font-mono-num text-2xl font-bold ${criticalCount > 0 ? 'text-[#B91C1C] dark:text-[#EF4444]' : 'text-[#15803D] dark:text-[#22C55E]'}`}>{criticalCount}</div>
        </div>
        <div className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-4">
          <div className="text-xs text-[#57534E] dark:text-[#A8A29E]">Open High Priority</div>
          <div className="mt-1 font-mono-num text-2xl font-bold text-[#B45309] dark:text-[#F59E0B]">{highCount}</div>
        </div>
        <div className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-4">
          <div className="text-xs text-[#57534E] dark:text-[#A8A29E]">Resolved</div>
          <div className="mt-1 font-mono-num text-2xl font-bold text-[#15803D] dark:text-[#22C55E]">{resolvedCount}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 text-xs">
        <select value={severityFilter} onChange={(e) => setSeverityFilter(e.target.value)} className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] px-3 py-2">
          {['All', 'Critical', 'High', 'Medium', 'Low'].map((s) => (
            <option key={s} value={s}>{s === 'All' ? 'All Severities' : s}</option>
          ))}
        </select>
        <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] px-3 py-2">
          {['All', 'Speaker', 'Room', 'Track', 'Capacity', 'Budget', 'Operational'].map((c) => (
            <option key={c} value={c}>{c === 'All' ? 'All Categories' : c}</option>
          ))}
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] px-3 py-2">
          {['All', 'Open', 'Acknowledged', 'Resolved'].map((st) => (
            <option key={st} value={st}>{st === 'All' ? 'All Statuses' : st}</option>
          ))}
        </select>
      </div>

      {/* Risk List */}
      <div className="space-y-3">
        {filteredRisks.map((r) => (
          <div key={r.id} className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className={`font-semibold ${r.severity === 'Critical' ? 'text-[#B91C1C] dark:text-[#EF4444]' : r.severity === 'High' ? 'text-[#B45309] dark:text-[#F59E0B]' : 'text-[#0F766E] dark:text-[#14B8A6]'}`}>
                  {r.severity}
                </span>
                <span aria-hidden="true">·</span>
                <span>{r.category}</span>
                <span aria-hidden="true">·</span>
                <span className="capitalize">Agent: {r.responsible_agent.replace('_', ' ')}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">{r.affected_resource}</span>
              </div>
              <div className="font-medium text-sm flex items-center gap-1.5">
                {r.status === 'Resolved' ? <CheckCircle2 className="h-4 w-4 text-[#15803D] dark:text-[#22C55E] shrink-0" /> : <AlertTriangle className="h-4 w-4 text-[#B45309] dark:text-[#F59E0B] shrink-0" />}
                <span>{r.description}</span>
              </div>
              {r.explanation && <div className="text-xs text-[#57534E] dark:text-[#A8A29E]">{r.explanation}</div>}
              <div className="text-xs text-[#0F766E] dark:text-[#14B8A6]">Recommended: {r.recommended_action}</div>
            </div>

            <select
              value={r.status}
              onChange={(e) => handleRiskStatus(r.id, e.target.value as Risk['status'])}
              className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#191614] px-3 py-1.5 text-xs font-medium shrink-0"
            >
              <option value="Open">Open</option>
              <option value="Acknowledged">Acknowledged</option>
              <option value="Resolved">Resolved</option>
            </select>
          </div>
        ))}
      </div>

      {/* Revision History */}
      <div className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-5 space-y-3">
        <h2 className="font-display text-base font-semibold">Correction & Revision History</h2>
        {plan.revisions.length === 0 ? (
          <div className="text-xs text-[#57534E] dark:text-[#A8A29E]">No revisions logged yet.</div>
        ) : (
          <div className="divide-y divide-[#E6DFD3] dark:divide-[#312B26] text-xs">
            {plan.revisions.map((rev) => (
              <div key={rev.id} className="py-3 space-y-1">
                <div className="flex items-center justify-between font-medium">
                  <span>Revision #{rev.revision_number} · {rev.changed_section}</span>
                  <span className="font-mono-num text-[#15803D] dark:text-[#22C55E]">{rev.validation_status}</span>
                </div>
                <div className="text-[#57534E] dark:text-[#A8A29E]">{rev.reason}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
