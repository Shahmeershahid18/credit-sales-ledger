'use client';

import { useSyncExternalStore } from 'react';

// What the phone or browser can do, read safely on the server (always the fallback there)

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

declare global {
  interface Window {
    __installPrompt?: InstallPrompt | null;
  }
}

const never = () => () => {};

function onEvents(events: string[]) {
  return (notify: () => void) => {
    events.forEach((e) => window.addEventListener(e, notify));
    return () => events.forEach((e) => window.removeEventListener(e, notify));
  };
}

const onlineEvents = onEvents(['online', 'offline']);
const installEvents = onEvents(['installpromptchange', 'appinstalled']);

export const useOnline = () => useSyncExternalStore(onlineEvents, () => navigator.onLine, () => true);

const standalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** Opened from the home screen icon. null until known. */
export const useInstalled = () => useSyncExternalStore<boolean | null>(never, standalone, () => null);

/** Chrome's and Edge's install prompt, when the app can be installed with a button */
export const useInstallPrompt = () => useSyncExternalStore(installEvents, () => window.__installPrompt ?? null, () => null);

const ios = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const useIsIos = () => useSyncExternalStore(never, ios, () => false);

const canSharePdf = () => {
  if (!window.matchMedia('(pointer: coarse)').matches || !navigator.canShare) return false;
  return navigator.canShare({ files: [new File([''], 'a.pdf', { type: 'application/pdf' })] });
};
/** A phone or tablet whose share menu takes PDF files */
export const useCanSharePdf = () => useSyncExternalStore(never, canSharePdf, () => false);
