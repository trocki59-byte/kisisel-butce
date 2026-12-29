import type {
  Bank,
  CurrencyCode,
  FinancialProduct,
  RecurringPayment,
  Transaction,
} from '../types';
import {
  daysUntilDayOfMonth,
  formatMoney,
  getUpcomingDueDate,
  getUpcomingDueMonthISO,
} from './format';

export type PaymentReminderSource = 'loan' | 'credit_card' | 'kmh' | 'recurring';

export interface UnifiedPaymentReminder {
  id: string;
  source: PaymentReminderSource;
  sourceLabel: string;
  title: string;
  subtitle: string;
  amount: number;
  currency: CurrencyCode;
  dueDay: number;
  daysLeft: number;
  remindDaysBefore: number;
  isDueAlert: boolean; // !isPaidThisMonth && daysLeft <= remindDaysBefore
  isPaidThisMonth: boolean;
  paidAmountThisMonth?: number;
  product?: FinancialProduct;
  recurring?: RecurringPayment;
  bank?: Bank;
}

function getProductPaidAmountForCycle(
  productId: string,
  dueDay: number,
  transactions: Transaction[]
): number {
  const dueDate = getUpcomingDueDate(dueDay);
  const dueMonth = getUpcomingDueMonthISO(dueDay);
  const dueTime = dueDate.getTime();
  const windowStartTime = dueTime - 10 * 86_400_000;

  let paidSum = 0;
  for (const tx of transactions) {
    if (tx.kind !== 'debt_payment' || tx.targetProductId !== productId) continue;
    if (tx.date.startsWith(dueMonth)) {
      paidSum += tx.amount;
      continue;
    }
    const [y, m, d] = tx.date.split('-').map(Number);
    const txTime = new Date(y, m - 1, d).getTime();
    if (txTime >= windowStartTime && txTime <= dueTime) {
      paidSum += tx.amount;
    }
  }
  return paidSum;
}

export function buildUnifiedReminders(
  products: FinancialProduct[],
  recurringPayments: RecurringPayment[],
  banks: Bank[],
  transactions: Transaction[],
  defaultRemindDaysBefore = 1
): UnifiedPaymentReminder[] {
  const bankMap = new Map(banks.map((b) => [b.id, b]));
  const productMap = new Map(products.map((p) => [p.id, p]));
  const items: UnifiedPaymentReminder[] = [];

  for (const p of products) {
    if (p.type === 'account' || !p.dueDay || p.balance <= 0) continue;
    const bank = bankMap.get(p.bankId);
    const daysLeft = daysUntilDayOfMonth(p.dueDay);
    const amount =
      p.type === 'loan' && p.monthlyInstallment
        ? Math.min(p.monthlyInstallment, p.balance)
        : p.balance;
    const sourceLabel =
      p.type === 'loan' ? 'Kredi' : p.type === 'credit_card' ? 'Kredi Kartı' : 'KMH';
    const paidAmountThisMonth = getProductPaidAmountForCycle(p.id, p.dueDay, transactions);
    const isPaidThisMonth = paidAmountThisMonth > 0;

    items.push({
      id: `prod_${p.id}`,
      source: p.type,
      sourceLabel,
      title: p.name,
      subtitle: `${bank?.name || 'Banka'} • Her ayın ${p.dueDay}. günü`,
      amount,
      currency: p.currency,
      dueDay: p.dueDay,
      daysLeft,
      remindDaysBefore: defaultRemindDaysBefore,
      isDueAlert: !isPaidThisMonth && daysLeft <= defaultRemindDaysBefore,
      isPaidThisMonth,
      paidAmountThisMonth,
      product: p,
      bank,
    });
  }

  for (const rec of recurringPayments) {
    if (!rec.isActive) continue;
    const bank = rec.bankId ? bankMap.get(rec.bankId) : undefined;
    const prod = rec.productId ? productMap.get(rec.productId) : undefined;
    const daysLeft = daysUntilDayOfMonth(rec.dueDay);
    const targetDueMonth = getUpcomingDueMonthISO(rec.dueDay);
    const isPaidThisMonth = rec.lastPaidMonth === targetDueMonth;

    items.push({
      id: `rec_${rec.id}`,
      source: 'recurring',
      sourceLabel: rec.category,
      title: rec.title,
      subtitle: `${prod ? `${prod.name} • ` : bank ? `${bank.name} • ` : ''}Her ayın ${rec.dueDay}. günü`,
      amount: rec.amount,
      currency: rec.currency,
      dueDay: rec.dueDay,
      daysLeft,
      remindDaysBefore: rec.remindDaysBefore,
      isDueAlert: !isPaidThisMonth && daysLeft <= rec.remindDaysBefore,
      isPaidThisMonth,
      paidAmountThisMonth: isPaidThisMonth ? rec.amount : 0,
      recurring: rec,
      bank,
    });
  }

  return items.sort((a, b) => {
    if (a.isPaidThisMonth !== b.isPaidThisMonth) {
      return a.isPaidThisMonth ? 1 : -1;
    }
    return a.daysLeft - b.daysLeft;
  });
}

export function isBrowserNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!isBrowserNotificationSupported()) return 'unsupported';
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (!isBrowserNotificationSupported()) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function sendDeviceNotification(title: string, body: string, tag?: string): Promise<boolean> {
  if (!isBrowserNotificationSupported() || Notification.permission !== 'granted') {
    return false;
  }

  const options: NotificationOptions = {
    body,
    icon: './icon.svg',
    badge: './icon.svg',
    tag: tag || `kb-${Date.now()}`,
    lang: 'tr',
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return true;
      }
    }
  } catch {
    // Fall back to direct Notification constructor
  }

  try {
    new Notification(title, options);
    return true;
  } catch {
    return false;
  }
}

/**
 * Fires deduplicated device notifications once per day for any payment due within its remind window
 * (default: 1 day before or today).
 */
export async function dispatchDueNotifications(
  reminders: UnifiedPaymentReminder[],
  notificationsEnabled: boolean
): Promise<number> {
  if (!notificationsEnabled) return 0;
  if (!isBrowserNotificationSupported() || Notification.permission !== 'granted') return 0;

  const todayKey = new Date().toISOString().slice(0, 10);
  let sentCount = 0;

  for (const item of reminders) {
    if (!item.isDueAlert || item.isPaidThisMonth) continue;

    const dedupeKey = `kb_notified_${item.id}_${todayKey}`;
    try {
      if (localStorage.getItem(dedupeKey) === '1') continue;
    } catch {
      // Ignore storage access restriction
    }

    const dayPrefix =
      item.daysLeft === 0
        ? 'Bugün Son Gün'
        : item.daysLeft === 1
        ? 'Yarın Ödeme Günü'
        : `${item.daysLeft} Gün Kaldı`;

    const title = `${dayPrefix}: ${item.title}`;
    const body = `${formatMoney(item.amount, item.currency)} • ${item.sourceLabel} • ${item.subtitle}`;

    const sent = await sendDeviceNotification(title, body, dedupeKey);
    if (sent) {
      sentCount += 1;
      try {
        localStorage.setItem(dedupeKey, '1');
      } catch {
        // Ignore storage errors
      }
    }
  }

  return sentCount;
}

/**
 * Generates an RFC 5545 monthly recurring .ics calendar file with a 1-day-prior VALARM
 * so iOS, Android, Google Calendar, and Desktop Calendars alert even when the browser is closed.
 */
export function downloadRemindersIcs(reminders: UnifiedPaymentReminder[]): void {
  if (reminders.length === 0) return;

  const now = new Date();
  const dtStamp = now
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');

  const pad2 = (n: number) => String(n).padStart(2, '0');
  const escapeIcs = (s: string) =>
    s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Kisisel Butce//Odeme Hatirlaticilari//TR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Kişisel Bütçe Ödeme Hatırlatıcıları',
  ];

  for (const item of reminders) {
    const daysInCurrentMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const dayClamped = Math.min(item.dueDay, daysInCurrentMonth);
    let targetDate = new Date(now.getFullYear(), now.getMonth(), dayClamped);
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (targetDate < todayStart) {
      const nextMonthDays = new Date(now.getFullYear(), now.getMonth() + 2, 0).getDate();
      targetDate = new Date(
        now.getFullYear(),
        now.getMonth() + 1,
        Math.min(item.dueDay, nextMonthDays)
      );
    }

    const startYmd = `${targetDate.getFullYear()}${pad2(targetDate.getMonth() + 1)}${pad2(
      targetDate.getDate()
    )}`;
    const nextDay = new Date(targetDate.getTime() + 86_400_000);
    const endYmd = `${nextDay.getFullYear()}${pad2(nextDay.getMonth() + 1)}${pad2(
      nextDay.getDate()
    )}`;

    const triggerDays = Math.max(1, item.remindDaysBefore || 1);
    const summary = `${item.title} (${formatMoney(item.amount, item.currency)})`;
    const description = `${item.sourceLabel} ödemesi - ${item.subtitle}`;

    lines.push(
      'BEGIN:VEVENT',
      `UID:${item.id}@kisisel-butce`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART;VALUE=DATE:${startYmd}`,
      `DTEND;VALUE=DATE:${endYmd}`,
      `RRULE:FREQ=MONTHLY;BYMONTHDAY=${Math.min(item.dueDay, 28)}`,
      `SUMMARY:${escapeIcs(summary)}`,
      `DESCRIPTION:${escapeIcs(description)}`,
      'BEGIN:VALARM',
      `TRIGGER:-P${triggerDays}DT15H`,
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcs(`Yarın ödeme günü: ${summary}`)}`,
      'END:VALARM',
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'kisisel-butce-odeme-hatirlaticilari.ics';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
