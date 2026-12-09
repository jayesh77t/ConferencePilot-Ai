import type { CurrencyCode } from '../shared/types';

export function formatCurrency(amount: number, currency: CurrencyCode = 'INR'): string {
  const safe = Number(amount) || 0;
  if (currency === 'INR') {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(safe);
  }
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatTimeShort(isoDateTime: string): string {
  if (!isoDateTime) return '';
  if (isoDateTime.includes('T')) {
    return isoDateTime.slice(11, 16);
  }
  return isoDateTime;
}

export function formatDateShort(isoDate: string): string {
  if (!isoDate) return '';
  const datePart = isoDate.slice(0, 10);
  const dt = new Date(`${datePart}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return datePart;
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatDateRange(start: string, end: string): string {
  if (!start || !end) return '';
  if (start === end) return formatDateShort(start);
  return `${formatDateShort(start)} – ${formatDateShort(end)}`;
}

export function getDaysCountdown(startDate: string): string {
  const target = Date.parse(`${startDate}T09:00:00`);
  if (Number.isNaN(target)) return 'Upcoming';
  const diffDays = Math.ceil((target - Date.now()) / 86400000);
  if (diffDays > 0) return `${diffDays} days away`;
  if (diffDays === 0) return 'Starts today';
  return `${Math.abs(diffDays)} days ago`;
}
