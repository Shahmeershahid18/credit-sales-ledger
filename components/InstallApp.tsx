'use client';

import React, { useState, useSyncExternalStore } from 'react';
import { Download, Share, SquarePlus, X } from 'lucide-react';
import { useInstalled, useInstallPrompt, useIsIos } from '@/lib/use-device';
import { LogoMark } from './Logo';
import { buttonClass, cardClass } from './ui';

const DISMISSED = 'install-banner-dismissed';

function isDismissed() {
  try {
    return localStorage.getItem(DISMISSED) === '1';
  } catch {
    return false; // storage blocked
  }
}

/**
 * How to put the app on the home screen: a button on Android and Windows, the steps on
 * iPhone. Nothing when it is already installed. `banner` is the dashboard's phone-only
 * version, which can be closed for good.
 */
export function InstallApp({ banner = false }: { banner?: boolean }) {
  const installed = useInstalled();
  const prompt = useInstallPrompt();
  const isIos = useIsIos();
  const [closed, setClosed] = useState(false);
  const dismissed = useSyncExternalStore(() => () => {}, isDismissed, () => true);

  if (installed !== false) return null;
  if (banner && (closed || dismissed || (!prompt && !isIos))) return null;

  const install = async () => {
    if (!prompt) return;
    await prompt.prompt();
    await prompt.userChoice;
    // A prompt works once; the browser sends a new one if it was dismissed
    window.__installPrompt = null;
    window.dispatchEvent(new Event('installpromptchange'));
  };

  const close = () => {
    setClosed(true);
    try {
      localStorage.setItem(DISMISSED, '1');
    } catch {
      // Storage blocked: it stays closed until the next visit
    }
  };

  return (
    <section className={`${cardClass} p-4 flex items-start gap-3 ${banner ? 'lg:hidden print:hidden' : ''}`}>
      <LogoMark className="w-11 h-11 shrink-0" />
      <div className="min-w-0 flex-1">
        <h2 className="text-sm font-semibold text-zinc-900">Install the app</h2>
        {prompt ? (
          <>
            <p className="mt-0.5 text-sm text-zinc-500">Its own icon, full screen, no browser bars.</p>
            <button type="button" onClick={install} className={buttonClass('success', 'mt-3')}>
              <Download className="w-4 h-4" />
              Install
            </button>
          </>
        ) : isIos ? (
          <ol className="mt-1.5 space-y-1.5 text-sm text-zinc-600">
            <li>
              1. Open this page in Safari and tap <Share className="inline w-4 h-4 -mt-1 text-sky-600" aria-hidden="true" />{' '}
              <span className="font-medium text-zinc-900">Share</span>
            </li>
            <li>
              2. Choose <SquarePlus className="inline w-4 h-4 -mt-0.5 text-zinc-500" aria-hidden="true" />{' '}
              <span className="font-medium text-zinc-900">Add to Home Screen</span>
            </li>
          </ol>
        ) : (
          <p className="mt-0.5 text-sm text-zinc-500">
            Open your browser&apos;s menu and choose <span className="font-medium text-zinc-900">Install app</span> or{' '}
            <span className="font-medium text-zinc-900">Add to Home screen</span>.
          </p>
        )}
      </div>
      {banner && (
        <button
          type="button"
          onClick={close}
          aria-label="Close"
          className="-mt-1.5 -mr-1.5 w-9 h-9 rounded-lg flex items-center justify-center text-zinc-400 active:bg-zinc-100"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </section>
  );
}
