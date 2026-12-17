import { formatRs } from './format';

// What the daily notifications say. Kept apart from sending them so it can be checked alone.

export const BILL_DAYS = 3; // bills due within this many days are included

export type PushMessage = { title: string; body: string; url: string; tag: string };
export type UnpaidBill = { kind: 'customer' | 'vendor'; customer_id: string; due_date: string; outstanding: number };

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const sum = (bills: UnpaidBill[]) => bills.reduce((total, b) => total + b.outstanding, 0);
const parties = (bills: UnpaidBill[]) => new Set(bills.map((b) => b.customer_id)).size;

/**
 * At most two messages for one ledger: customers who are overdue, and vendor bills that are
 * overdue or due by `soon`. Nothing to say, no message. A bill is overdue from the day
 * after its due date, as on the Overdue page.
 */
export function buildReminders(bills: UnpaidBill[], today: string, soon: string): PushMessage[] {
  const unpaid = bills.filter((b) => b.outstanding > 0);
  const messages: PushMessage[] = [];

  const overdue = unpaid.filter((b) => b.kind === 'customer' && b.due_date < today);
  if (overdue.length) {
    messages.push({
      title: `${formatRs(sum(overdue))} overdue`,
      body: `From ${plural(parties(overdue), 'customer', 'customers')}. Tap to see who and send reminders.`,
      url: '/overdue',
      tag: 'overdue',
    });
  }

  const late = unpaid.filter((b) => b.kind === 'vendor' && b.due_date < today);
  const due = unpaid.filter((b) => b.kind === 'vendor' && b.due_date >= today && b.due_date <= soon);
  if (late.length || due.length) {
    const parts = [
      late.length ? `${formatRs(sum(late))} overdue` : '',
      due.length ? `${formatRs(sum(due))} due within ${BILL_DAYS} days` : '',
    ].filter(Boolean);
    messages.push({
      title: `Bills to pay: ${formatRs(sum(late) + sum(due))}`,
      body: `To ${plural(parties([...late, ...due]), 'vendor', 'vendors')}: ${parts.join(', ')}.`,
      url: '/bills',
      tag: 'bills',
    });
  }
  return messages;
}
