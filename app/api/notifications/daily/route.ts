import { createHash, timingSafeEqual } from 'node:crypto';
import type { NextRequest } from 'next/server';
import { sendDailyReminders } from '@/lib/notifications';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const digest = (value: string) => createHash('sha256').update(value).digest();

/**
 * Called once a day by a scheduler (vercel.json, or any service that can call an address)
 * with "Authorization: Bearer <CRON_SECRET>". Sends the overdue and bills-to-pay reminders.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return Response.json({ error: 'CRON_SECRET is not set.' }, { status: 503 });
  if (!timingSafeEqual(digest(request.headers.get('authorization') ?? ''), digest(`Bearer ${secret}`))) {
    return Response.json({ error: 'Not allowed.' }, { status: 401 });
  }
  try {
    return Response.json(await sendDailyReminders());
  } catch (err) {
    console.error('Daily reminders failed:', err);
    return Response.json({ error: 'The reminders could not be sent. See the server log.' }, { status: 500 });
  }
}
