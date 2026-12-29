import type { CurrencyCode } from '../types';

export function formatMoney(amount: number, currency: CurrencyCode = 'TRY'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('tr-TR', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function formatCompactMoney(amount: number, currency: CurrencyCode = 'TRY'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  if (Math.abs(safe) >= 1_000_000) {
    return `${new Intl.NumberFormat('tr-TR', {
      maximumFractionDigits: 1,
    }).format(safe / 1_000_000)} Mn ${currencySymbol(currency)}`;
  }
  return formatMoney(safe, currency);
}

export function currencySymbol(currency: CurrencyCode = 'TRY'): string {
  switch (currency) {
    case 'USD':
      return '$';
    case 'EUR':
      return '€';
    default:
      return '₺';
  }
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentMonthISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function formatMonthLabel(monthIso: string): string {
  const [yStr, mStr] = monthIso.split('-');
  const year = Number(yStr);
  const monthIndex = Number(mStr) - 1;
  if (!Number.isFinite(year) || !Number.isFinite(monthIndex)) return monthIso;
  const date = new Date(year, monthIndex, 1);
  return new Intl.DateTimeFormat('tr-TR', {
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function formatDateTR(dateIso: string): string {
  const [yStr, mStr, dStr] = dateIso.split('-');
  const date = new Date(Number(yStr), Number(mStr) - 1, Number(dStr));
  if (Number.isNaN(date.getTime())) return dateIso;
  return new Intl.DateTimeFormat('tr-TR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function getUpcomingDueDate(dueDay: number): Date {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const daysInThisMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const targetThisMonth = new Date(
    now.getFullYear(),
    now.getMonth(),
    Math.min(dueDay, daysInThisMonth)
  );
  if (targetThisMonth >= today) {
    return targetThisMonth;
  }
  const daysInNextMonth = new Date(now.getFullYear(), now.getMonth() + 2, 0).getDate();
  return new Date(
    now.getFullYear(),
    now.getMonth() + 1,
    Math.min(dueDay, daysInNextMonth)
  );
}

export function getUpcomingDueMonthISO(dueDay: number): string {
  const d = getUpcomingDueDate(dueDay);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function daysUntilDayOfMonth(dueDay: number): number {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = getUpcomingDueDate(dueDay);
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}

/**
 * Estimates monthly KMH interest (akdi faiz + %15 KKDF + %15 BSMV = 1.30x multiplier)
 */
export function estimateKmhMonthlyCost(usedBalance: number, monthlyRatePercent: number): number {
  if (usedBalance <= 0 || monthlyRatePercent <= 0) return 0;
  return usedBalance * (monthlyRatePercent / 100) * 1.3;
}

export function shiftMonth(monthIso: string, delta: number): string {
  const [yStr, mStr] = monthIso.split('-');
  const d = new Date(Number(yStr), Number(mStr) - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
