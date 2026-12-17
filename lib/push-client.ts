import { unsubscribePushAction } from '@/app/actions/notifications';

// This phone's notification subscription (browser side)

export function pushSupported() {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

export async function currentPush(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null;
  const registration = await navigator.serviceWorker.getRegistration('/');
  return (await registration?.pushManager.getSubscription()) ?? null;
}

/** Stops notifications on this phone and forgets it on the server */
export async function turnOffPush(): Promise<void> {
  const subscription = await currentPush();
  if (!subscription) return;
  await subscription.unsubscribe();
  await unsubscribePushAction(subscription.endpoint);
}

/** The server's public key in the form the browser wants */
export function keyBytes(base64Url: string): Uint8Array<ArrayBuffer> {
  const base64 = (base64Url + '='.repeat((4 - (base64Url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}
