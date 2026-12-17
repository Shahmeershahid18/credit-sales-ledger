'use server';

import { requireUser } from '@/lib/auth';
import { removeSubscription, saveSubscription, sendToUser } from '@/lib/notifications';
import { PushSubscriptionSchema, firstIssue } from '@/lib/validators';

type Result = { success: true } | { success: false; error: string };

const failed = (err: unknown, fallback: string): Result => ({ success: false, error: err instanceof Error ? err.message : fallback });

export async function subscribePushAction(input: unknown): Promise<Result> {
  try {
    const auth = await requireUser();
    if (auth.mode !== 'live') return { success: false, error: 'Notifications are not available in demo mode.' };
    const parsed = PushSubscriptionSchema.safeParse(input);
    if (!parsed.success) return { success: false, error: firstIssue(parsed.error) };
    await saveSubscription(auth.user.id, parsed.data);
    return { success: true };
  } catch (err) {
    return failed(err, 'Notifications could not be turned on.');
  }
}

export async function unsubscribePushAction(endpoint: string): Promise<Result> {
  try {
    const auth = await requireUser();
    if (auth.mode === 'live' && typeof endpoint === 'string') await removeSubscription(auth.user.id, endpoint);
    return { success: true };
  } catch (err) {
    return failed(err, 'Notifications could not be turned off.');
  }
}

/** Sends a test to every device the signed-in user has turned notifications on for */
export async function testPushAction(): Promise<Result> {
  try {
    const auth = await requireUser();
    if (auth.mode !== 'live') return { success: false, error: 'Notifications are not available in demo mode.' };
    const sent = await sendToUser(auth.user.id, [
      { title: 'Notifications are on', body: 'Overdue customers and bills to pay will show here.', url: '/more', tag: 'test' },
    ]);
    return sent > 0 ? { success: true } : { success: false, error: 'The test could not be sent. Turn notifications off and on again.' };
  } catch (err) {
    return failed(err, 'The test could not be sent.');
  }
}
