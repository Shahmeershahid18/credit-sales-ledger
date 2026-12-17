'use client';

import { useEffect } from 'react';
import { WifiOff } from 'lucide-react';
import { useOnline } from '@/lib/use-device';

/** Starts the service worker and shows a strip while there is no internet */
export function PwaRuntime() {
  const online = useOnline();

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch((error) => {
        console.warn('The app could not set up its offline page and notifications.', error);
      });
    }
  }, []);

  if (online) return null;
  return (
    <p
      role="status"
      className="print:hidden fixed z-50 inset-x-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] lg:left-auto lg:right-6 lg:bottom-6 lg:w-80 px-3.5 py-2.5 rounded-xl bg-zinc-900 text-white text-sm flex items-center gap-2.5 shadow-lg"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      No internet. Entries can&apos;t be saved until you&apos;re back online.
    </p>
  );
}
