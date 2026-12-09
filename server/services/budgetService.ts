import type { BudgetAllocation, BudgetSummary, Expense } from '../../src/shared/types.ts';

export function calculateBudgetSummary(
  totalBudget: number,
  allocations: BudgetAllocation[],
  expenses: Expense[] = []
): BudgetSummary {
  const safeTotal = Math.max(0, Number(totalBudget) || 0);
  let allocatedBudget = 0;
  let actualFromAllocations = 0;
  let contingencyReserve = 0;

  for (const item of allocations) {
    const est = Math.max(0, Number(item.estimated_amount) || 0);
    const act = Math.max(0, Number(item.actual_amount) || 0);
    allocatedBudget += est;
    actualFromAllocations += act;
    if (item.category.toLowerCase().includes('contingency')) {
      contingencyReserve += est;
    }
  }

  const expensesSum = expenses.reduce((sum, e) => sum + Math.max(0, Number(e.amount) || 0), 0);
  const actualSpending = Math.max(actualFromAllocations, expensesSum);
  const remainingBudget = safeTotal - allocatedBudget;
  const overBudget = allocatedBudget > safeTotal || actualSpending > safeTotal;
  const utilizationPercent = safeTotal > 0 ? Math.round((allocatedBudget / safeTotal) * 1000) / 10 : 0;

  return {
    totalBudget: safeTotal,
    allocatedBudget,
    actualSpending,
    remainingBudget,
    contingencyReserve,
    overBudget,
    utilizationPercent,
  };
}

export function validateBudgetAllocations(
  totalBudget: number,
  allocations: BudgetAllocation[]
): Array<{ severity: 'Critical' | 'High' | 'Medium'; description: string; affectedResource: string; recommendedAction: string }> {
  const issues: Array<{ severity: 'Critical' | 'High' | 'Medium'; description: string; affectedResource: string; recommendedAction: string }> = [];

  for (const alloc of allocations) {
    if (alloc.estimated_amount < 0 || alloc.actual_amount < 0) {
      issues.push({
        severity: 'Critical',
        description: `Negative budget amount detected in ${alloc.category}.`,
        affectedResource: alloc.id,
        recommendedAction: 'Set estimated and actual amounts to non-negative values.',
      });
    }
    if (alloc.actual_amount > alloc.estimated_amount && alloc.estimated_amount > 0) {
      issues.push({
        severity: 'Medium',
        description: `Actual spend exceeds estimated allocation for ${alloc.category}.`,
        affectedResource: alloc.id,
        recommendedAction: `Increase ${alloc.category} allocation or draw from Contingency Reserve.`,
      });
    }
  }

  const summary = calculateBudgetSummary(totalBudget, allocations);
  if (summary.allocatedBudget > summary.totalBudget) {
    issues.push({
      severity: 'Critical',
      description: `Total allocated budget (${summary.allocatedBudget}) exceeds available budget (${summary.totalBudget}).`,
      affectedResource: 'budget_total',
      recommendedAction: 'Reduce non-essential category allocations or increase total conference budget.',
    });
  }

  if (summary.totalBudget > 0 && summary.contingencyReserve < summary.totalBudget * 0.05) {
    issues.push({
      severity: 'Medium',
      description: 'Contingency reserve is below the recommended 5% threshold.',
      affectedResource: 'contingency_reserve',
      recommendedAction: 'Allocate at least 5% of total budget to Contingency Reserve.',
    });
  }

  return issues;
}
