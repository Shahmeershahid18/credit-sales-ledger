'use client';

import React, { useEffect, useState } from 'react';
import { Bell, BellOff, Loader2 } from 'lucide-react';
import { subscribePushAction, testPushAction } from '@/app/actions/notifications';
import { actionFailed } from '@/lib/action-failed';
import { currentPush, keyBytes, pushSupported, turnOffPush } from '@/lib/push-client';
import { useInstalled, useIsIos } from '@/lib/use-device';
import { FormError, buttonClass, cardClass } from './ui';

type Status = 'checking' | 'unsupported' | 'blocked' | 'off' | 'on';

async function readStatus(): Promise<Status> {
  try {
    if (!pushSupported()) return 'unsupported';
    if (Notification.permission === 'denied') return 'blocked';
    return (await currentPush()) && Notification.permission === 'granted' ? 'on' : 'off';
  } catch {
    return 'unsupported';
  }
}

/**
 * Daily reminders on this phone: overdue customers and bills to pay.
 * publicKey is null until the server has its notification keys.
 */
export function NotificationSettings({ publicKey }: { publicKey: string | null }) {
  const installed = useInstalled();
  const isIos = useIsIos();
  const [status, setStatus] = useState<Status>('checking');
  const [busy, setBusy] = useState<'switch' | 'test' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    let current = true;
    readStatus().then((s) => current && setStatus(s));
    return () => {
      current = false;
    };
  }, []);

  const turnOn = async () => {
    if (!publicKey) return;
    setBusy('switch');
    setError(null);
    try {
      if ((await Notification.requestPermission()) === 'granted') {
        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
        const result = await subscribePushAction(subscription.toJSON()).catch(actionFailed);
        if (!result.success) {
          await subscription.unsubscribe();
          setError(result.error);
        }
      }
    } catch {
      setError('Notifications could not be turned on in this browser.');
    }
    setStatus(await readStatus());
    setBusy(null);
  };

  const turnOff = async () => {
    setBusy('switch');
    setError(null);
    setSent(false);
    await turnOffPush().catch(() => {});
    setStatus(await readStatus());
    setBusy(null);
  };

  const test = async () => {
    setBusy('test');
    setError(null);
    setSent(false);
    const result = await testPushAction().catch(actionFailed);
    setBusy(null);
    if (result.success) setSent(true);
    else setError(result.error);
  };

  const on = status === 'on';
  const text = !publicKey
    ? 'Not set up on the server yet. See “Notifications” in the README.'
    : status === 'unsupported' && isIos && installed === false
    ? 'On iPhone, add the app to your home screen first, then turn this on from the app.'
    : status === 'unsupported'
    ? 'This browser does not support notifications.'
    : status === 'blocked'
    ? 'Blocked for this app. Allow notifications in your phone’s settings, then come back.'
    : 'A reminder each morning on this device when customers are overdue or bills are due within 3 days.';

  return (
    <section className={`${cardClass} p-4`}>
      <div className="flex items-center gap-3">
        <span className="w-9 h-9 shrink-0 rounded-lg bg-zinc-100 text-zinc-700 flex items-center justify-center">
          {status === 'blocked' ? <BellOff className="w-[18px] h-[18px]" /> : <Bell className="w-[18px] h-[18px]" />}
        </span>
        <h2 id="notifications-label" className="flex-1 text-[15px] font-medium text-zinc-900">
          Notifications
        </h2>
        {publicKey && (on || status === 'off') && (
          <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-labelledby="notifications-label"
            disabled={busy !== null}
            onClick={on ? turnOff : turnOn}
            className={`relative w-12 h-7 rounded-full transition-colors disabled:opacity-60 ${on ? 'bg-emerald-600' : 'bg-zinc-300'}`}
          >
            <span
              className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white shadow flex items-center justify-center transition-transform ${
                on ? 'translate-x-5' : ''
              }`}
            >
              {busy === 'switch' && <Loader2 className="w-3.5 h-3.5 animate-spin text-zinc-500" />}
            </span>
          </button>
        )}
      </div>
      <p className="mt-2 text-sm text-zinc-500">{text}</p>
      {error && (
        <div className="mt-3">
          <FormError message={error} />
        </div>
      )}
      {on && publicKey && (
        <div className="mt-3 flex items-center gap-3">
          <button type="button" onClick={test} disabled={busy !== null} className={buttonClass('secondary')}>
            {busy === 'test' && <Loader2 className="w-4 h-4 animate-spin" />}
            Send a test
          </button>
          {sent && <span className="text-sm text-emerald-700">Sent</span>}
        </div>
      )}
    </section>
  );
}
