import 'server-only';
import { WebPushError, sendNotification } from 'web-push';
import { createAdminClient } from '@/lib/supabase/admin';
import { fetchAll } from '@/lib/queries';
import { addDays, getTodayDateStr } from '@/lib/format';
import { BILL_DAYS, PushMessage, UnpaidBill, buildReminders } from '@/lib/reminders';

// Push notifications. Subscriptions (one per phone or browser) are in push_subscriptions,
// which only the service role can read. Callers check who is signed in (or the cron
// secret) first.

const MIGRATION = 'supabase/migrations/20261217010000_push_subscriptions.sql';
const PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY || '';
const PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY || '';
// Who sends the messages, for the push services: your https address, or mailto:
const SUBJECT = process.env.VAPID_SUBJECT || 'https://example.com';

export type PushSubscriptionInput = { endpoint: string; keys: { p256dh: string; auth: string } };

/** The key browsers subscribe with; null until the notification settings are all there */
export function pushPublicKey(): string | null {
  return PUBLIC_KEY && PRIVATE_KEY && createAdminClient() ? PUBLIC_KEY : null;
}

function adminDb() {
  const db = createAdminClient();
  if (!db || !PUBLIC_KEY || !PRIVATE_KEY) throw new Error('Notifications are not set up on the server yet.');
  return db;
}

function dbError(error: { message: string; code?: string }): Error {
  if (['PGRST205', '42P01'].includes(error.code ?? '') || /schema cache|does not exist/i.test(error.message)) {
    return new Error(`Notifications need a database update. Run ${MIGRATION} in the Supabase SQL Editor.`);
  }
  return new Error(error.message);
}

/** A phone that another user signed in on before moves to this user */
export async function saveSubscription(userId: string, { endpoint, keys }: PushSubscriptionInput): Promise<void> {
  const { error } = await adminDb()
    .from('push_subscriptions')
    .upsert({ user_id: userId, endpoint, p256dh: keys.p256dh, auth: keys.auth }, { onConflict: 'endpoint' });
  if (error) throw dbError(error);
}

export async function removeSubscription(userId: string, endpoint: string): Promise<void> {
  const { error } = await adminDb().from('push_subscriptions').delete().eq('user_id', userId).eq('endpoint', endpoint);
  if (error) throw dbError(error);
}

/** Sends the messages to all of a user's devices. Returns how many devices took them. */
export async function sendToUser(userId: string, messages: PushMessage[]): Promise<number> {
  const db = adminDb();
  const { data, error } = await db.from('push_subscriptions').select('endpoint, p256dh, auth').eq('user_id', userId);
  if (error) throw dbError(error);

  const results = await Promise.all(
    data.map(async ({ endpoint, p256dh, auth }) => {
      try {
        for (const message of messages) {
          await sendNotification({ endpoint, keys: { p256dh, auth } }, JSON.stringify(message), {
            vapidDetails: { subject: SUBJECT, publicKey: PUBLIC_KEY, privateKey: PRIVATE_KEY },
            TTL: 12 * 60 * 60, // a phone that is off until night doesn't need the morning's reminder
            timeout: 10_000,
          });
        }
        return true;
      } catch (err) {
        const status = err instanceof WebPushError ? err.statusCode : null;
        if (status === 404 || status === 410) {
          // The app was removed from that phone, or notifications were turned off there
          await db.from('push_subscriptions').delete().eq('endpoint', endpoint);
        } else {
          console.error('A notification could not be sent:', status ?? err);
        }
        return false;
      }
    })
  );
  return results.filter(Boolean).length;
}

/** One ledger's unpaid bills that the reminders are about */
async function unpaidBills(ownerId: string, until: string): Promise<UnpaidBill[]> {
  const db = adminDb();
  const rows = await fetchAll((from, to) =>
    db
      .from('sale_balances')
      .select('id, kind, customer_id, due_date, outstanding')
      .eq('owner_id', ownerId)
      .gt('outstanding', 0)
      .lte('due_date', until)
      .order('id')
      .range(from, to)
  );
  return rows.map((r) => ({
    kind: r.kind === 'vendor' ? 'vendor' : 'customer',
    customer_id: r.customer_id ?? '',
    due_date: r.due_date ?? '',
    outstanding: Number(r.outstanding ?? 0),
  }));
}

/** The morning reminders: each active user with a subscribed device hears about their own ledger */
export async function sendDailyReminders(): Promise<{ users: number; devices: number; failed: number }> {
  const db = adminDb();
  const today = getTodayDateStr();
  const soon = addDays(today, BILL_DAYS);
  const totals = { users: 0, devices: 0, failed: 0 };

  const subscriptions = await fetchAll(async (from, to) => {
    const page = await db.from('push_subscriptions').select('user_id').order('endpoint').range(from, to);
    if (page.error) throw dbError(page.error);
    return page;
  });
  const ids = [...new Set(subscriptions.map((s) => s.user_id))];
  if (ids.length === 0) return totals;

  const { data: active, error } = await db.from('profiles').select('id').in('id', ids).eq('active', true);
  if (error) throw dbError(error);

  for (const { id } of active) {
    try {
      const messages = buildReminders(await unpaidBills(id, soon), today, soon);
      if (messages.length === 0) continue;
      totals.devices += await sendToUser(id, messages);
      totals.users += 1;
    } catch (err) {
      // One ledger's problem must not stop the others' reminders
      console.error('Reminders failed for one user:', err);
      totals.failed += 1;
    }
  }
  return totals;
}
