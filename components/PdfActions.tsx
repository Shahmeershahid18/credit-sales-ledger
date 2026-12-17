'use client';

import React, { useState } from 'react';
import { FileDown, Loader2, Share2 } from 'lucide-react';
import { useCanSharePdf } from '@/lib/use-device';
import { ButtonVariant, buttonClass } from './ui';

interface PdfActionsProps {
  href: string; // the route that sends the PDF
  label: string;
  title: string; // what is being shared
  variant?: ButtonVariant;
  compact?: boolean; // icons only, for list rows
}

const ICON_BUTTON = 'w-10 h-10 lg:w-8 lg:h-8 rounded-lg flex items-center justify-center text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 disabled:opacity-60';

/**
 * A PDF's buttons. On a computer: download. On a phone: share, which opens the phone's
 * share menu with the file (WhatsApp, email, print…), and download.
 */
export function PdfActions({ href, label, title, variant = 'primary', compact = false }: PdfActionsProps) {
  const canShare = useCanSharePdf();
  const [busy, setBusy] = useState(false);
  // Made already but not shared: phones only open the share menu soon after a tap
  const [ready, setReady] = useState<{ href: string; file: File } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const readyFile = ready?.href === href ? ready.file : null;

  const share = async () => {
    setError(null);
    let file = readyFile;
    if (!file) {
      setBusy(true);
      try {
        const response = await fetch(href, { cache: 'no-store' });
        if (!response.ok || !response.headers.get('Content-Type')?.includes('application/pdf')) {
          throw new Error(response.status === 404 ? 'There is nothing to share for this yet.' : 'The PDF could not be made. Please try again.');
        }
        const name = /filename="([^"]+)"/.exec(response.headers.get('Content-Disposition') ?? '')?.[1] ?? 'document.pdf';
        file = new File([await response.blob()], name, { type: 'application/pdf' });
      } catch (err) {
        setError(err instanceof TypeError ? 'No internet connection. Please try again.' : err instanceof Error ? err.message : 'The PDF could not be made.');
        return;
      } finally {
        setBusy(false);
      }
    }
    try {
      await navigator.share({ files: [file], title });
      setReady(null);
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'AbortError') setReady(null); // closed the share menu
      else if (name === 'NotAllowedError') setReady({ href, file }); // took too long: one more tap
      else setError('The share menu could not be opened. Use Download instead.');
    }
  };

  const shareText = busy ? 'Preparing…' : readyFile ? 'Ready, tap to share' : 'Share PDF';

  return (
    <>
      {canShare && (
        <button
          type="button"
          onClick={share}
          disabled={busy}
          aria-label={compact ? `Share: ${label}` : undefined}
          className={compact ? `${ICON_BUTTON} ${readyFile ? 'bg-emerald-50 text-emerald-700' : ''}` : buttonClass(readyFile ? 'success' : variant)}
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-4 h-4" />}
          {!compact && shareText}
        </button>
      )}
      {/* A plain link: the browser downloads the file the route sends. In a list row on a
          phone, sharing is enough: the share menu can save the file too. */}
      {!(compact && canShare) && (
        <a
          href={href}
          download
          aria-label={compact || canShare ? `Download: ${label}` : undefined}
          title={compact || canShare ? label : undefined}
          className={compact ? ICON_BUTTON : buttonClass(canShare ? 'secondary' : variant, canShare ? 'w-10 px-0!' : '')}
        >
          <FileDown className="w-4 h-4" />
          {!compact && !canShare && label}
        </a>
      )}
      {error && (
        <p role="alert" className="basis-full text-xs text-rose-700">
          {error}
        </p>
      )}
    </>
  );
}
