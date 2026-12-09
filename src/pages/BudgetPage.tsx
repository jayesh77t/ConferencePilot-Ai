import { AlertTriangle, Download, Plus, Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useConference } from '../context/ConferenceContext';
import { api } from '../services/api';
import type { BudgetAllocation } from '../shared/types';
import { formatCurrency } from '../utils/format';

export default function BudgetPage() {
  const { plan, activeEventId, currency, theme, refreshPlan, notify } = useConference();
  const [rows, setRows] = useState<BudgetAllocation[]>([]);
  const [newCat, setNewCat] = useState('');
  const [newDept, setNewDept] = useState('Operations');
  const [newEst, setNewEst] = useState(25000);
  const [expCategory, setExpCategory] = useState('');
  const [expAmount, setExpAmount] = useState(10000);
  const [expDesc, setExpDesc] = useState('');

  useEffect(() => {
    if (plan?.budgetAllocations) {
      setRows(plan.budgetAllocations);
      if (!expCategory && plan.budgetAllocations[0]) {
        setExpCategory(plan.budgetAllocations[0].category);
      }
    }
  }, [plan?.budgetAllocations]);

  if (!plan) return null;

  const isDark = theme === 'dark';
  const chartColors = {
    grid: isDark ? '#312B26' : '#E6DFD3',
    tick: isDark ? '#A8A29E' : '#57534E',
    tooltipBg: isDark ? '#1E1B18' : '#FFFFFF',
    tooltipBorder: isDark ? '#312B26' : '#E6DFD3',
    tooltipText: isDark ? '#F5F2EC' : '#1C1917',
    estimated: isDark ? '#EA580C' : '#C2410C',
    actual: isDark ? '#14B8A6' : '#0F766E',
  };

  const localAllocated = rows.reduce((s, r) => s + Math.max(0, Number(r.estimated_amount) || 0), 0);
  const localActual = rows.reduce((s, r) => s + Math.max(0, Number(r.actual_amount) || 0), 0);
  const totalBudget = plan.event.total_budget;
  const localRemaining = totalBudget - localAllocated;
  const localContingency = rows
    .filter((r) => r.category.toLowerCase().includes('contingency'))
    .reduce((s, r) => s + (Number(r.estimated_amount) || 0), 0);

  const handleSave = async () => {
    try {
      await api.updateBudgetAllocations(activeEventId, rows);
      await refreshPlan();
      notify('Budget allocations recalculated and verified by backend.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save budget', 'error');
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCat.trim()) return;
    const nextRows: BudgetAllocation[] = [
      ...rows,
      {
        id: `bdg_${Date.now()}`,
        event_id: activeEventId,
        category: newCat.trim(),
        department: newDept,
        estimated_amount: Math.max(0, Number(newEst)),
        actual_amount: 0,
        description: 'Custom organizer budget category',
      },
    ];
    setRows(nextRows);
    setNewCat('');
    await api.updateBudgetAllocations(activeEventId, nextRows);
    await refreshPlan();
    notify('Custom budget category added.', 'success');
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expDesc.trim()) return;
    await api.addExpense(activeEventId, {
      category: expCategory || rows[0]?.category || 'Miscellaneous',
      amount: Math.max(0, Number(expAmount)),
      description: expDesc,
      expense_date: new Date().toISOString().slice(0, 10),
    });
    setExpDesc('');
    await refreshPlan();
    notify('Expense recorded and actual spending updated.', 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Budget Planner</h1>
          <p className="text-sm text-[#57534E] dark:text-[#A8A29E]">
            Deterministic financial modeling with non-negative and total-cap enforcement.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <a
            href={`/api/events/${activeEventId}/export/budget.csv`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] px-3 py-2 text-xs font-medium hover:border-[#C2410C] dark:hover:border-[#EA580C]"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </a>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] px-4 py-2 text-xs font-semibold text-white transition-colors"
          >
            <Save className="h-3.5 w-3.5" /> Save & Recalculate
          </button>
        </div>
      </div>

      {/* 5 Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-4">
          <div className="text-xs text-[#57534E] dark:text-[#A8A29E]">Total Budget</div>
          <div className="mt-1 font-mono-num text-xl font-bold">{formatCurrency(totalBudget, currency)}</div>
        </div>
        <div className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-4">
          <div className="text-xs text-[#57534E] dark:text-[#A8A29E]">Allocated Budget</div>
          <div className={`mt-1 font-mono-num text-xl font-bold ${localAllocated > totalBudget ? 'text-[#B91C1C] dark:text-[#EF4444]' : ''}`}>
            {formatCurrency(localAllocated, currency)}
          </div>
        </div>
        <div className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-4">
          <div className="text-xs text-[#57534E] dark:text-[#A8A29E]">Actual Spending</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-[#0F766E] dark:text-[#14B8A6]">{formatCurrency(localActual, currency)}</div>
        </div>
        <div className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-4">
          <div className="text-xs text-[#57534E] dark:text-[#A8A29E]">Remaining Unallocated</div>
          <div className={`mt-1 font-mono-num text-xl font-bold ${localRemaining < 0 ? 'text-[#B91C1C] dark:text-[#EF4444]' : 'text-[#15803D] dark:text-[#22C55E]'}`}>
            {formatCurrency(localRemaining, currency)}
          </div>
        </div>
        <div className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-4">
          <div className="text-xs text-[#57534E] dark:text-[#A8A29E]">Contingency Reserve</div>
          <div className="mt-1 font-mono-num text-xl font-bold text-[#C2410C] dark:text-[#EA580C]">{formatCurrency(localContingency, currency)}</div>
        </div>
      </div>

      {localAllocated > totalBudget && (
        <div className="rounded-xl border border-[#B91C1C]/40 dark:border-[#EF4444]/40 bg-[#B91C1C]/10 p-4 flex items-center gap-2 text-xs text-[#B91C1C] dark:text-[#EF4444] font-medium">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>Allocated budget exceeds approved conference total by {formatCurrency(localAllocated - totalBudget, currency)}.</span>
        </div>
      )}

      {/* Chart */}
      <div className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-5">
        <h2 className="font-display text-base font-semibold mb-4">Estimated vs Actual by Category</h2>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows.map((r) => ({ name: r.category.slice(0, 14), estimated: r.estimated_amount, actual: r.actual_amount }))}>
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
              <Bar dataKey="estimated" name="Estimated" fill={chartColors.estimated} radius={[4, 4, 0, 0]} />
              <Bar dataKey="actual" name="Actual" fill={chartColors.actual} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Allocation Table */}
      <div className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#E6DFD3] dark:border-[#312B26] text-[#57534E] dark:text-[#A8A29E]">
            <tr>
              <th className="px-4 py-3 font-semibold">Category</th>
              <th className="px-4 py-3 font-semibold">Department</th>
              <th className="px-4 py-3 font-semibold">Purpose</th>
              <th className="px-4 py-3 font-semibold text-right">Estimated</th>
              <th className="px-4 py-3 font-semibold text-right">Actual</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E6DFD3] dark:divide-[#312B26]">
            {rows.map((row, idx) => (
              <tr key={row.id}>
                <td className="px-4 py-2.5 font-medium">{row.category}</td>
                <td className="px-4 py-2.5 text-[#57534E] dark:text-[#A8A29E]">{row.department}</td>
                <td className="px-4 py-2.5 text-[#57534E] dark:text-[#A8A29E] max-w-xs truncate">{row.description}</td>
                <td className="px-4 py-2.5 text-right">
                  <input
                    type="number"
                    min={0}
                    value={row.estimated_amount}
                    onChange={(e) => {
                      const val = Math.max(0, Number(e.target.value));
                      setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, estimated_amount: val } : r)));
                    }}
                    className="w-28 rounded border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-2 py-1 text-right font-mono-num"
                  />
                </td>
                <td className="px-4 py-2.5 text-right font-mono-num">{formatCurrency(row.actual_amount, currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Add Category + Record Expense */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleAddCategory} className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-4 space-y-3 text-xs">
          <div className="font-display text-sm font-semibold">Add Custom Budget Category</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input required placeholder="Category name" value={newCat} onChange={(e) => setNewCat(e.target.value)} className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2" />
            <input placeholder="Department" value={newDept} onChange={(e) => setNewDept(e.target.value)} className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2" />
            <input type="number" min={0} value={newEst} onChange={(e) => setNewEst(Number(e.target.value))} className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 font-mono-num" />
          </div>
          <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] px-4 py-2 font-semibold text-white transition-colors">
            <Plus className="h-3.5 w-3.5" /> Add Category
          </button>
        </form>

        <form onSubmit={handleAddExpense} className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-4 space-y-3 text-xs">
          <div className="font-display text-sm font-semibold">Record Actual Expense</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <select value={expCategory} onChange={(e) => setExpCategory(e.target.value)} className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#191614] px-3 py-2">
              {rows.map((r) => (
                <option key={r.id} value={r.category}>{r.category}</option>
              ))}
            </select>
            <input type="number" min={0} value={expAmount} onChange={(e) => setExpAmount(Number(e.target.value))} className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 font-mono-num" />
            <input required placeholder="Expense note" value={expDesc} onChange={(e) => setExpDesc(e.target.value)} className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2" />
          </div>
          <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] hover:bg-[#115E59] px-4 py-2 font-semibold text-white transition-colors">
            <Plus className="h-3.5 w-3.5" /> Log Expense
          </button>
        </form>
      </div>
    </div>
  );
}
