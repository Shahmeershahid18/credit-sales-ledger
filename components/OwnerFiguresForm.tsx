'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Check, Pencil, Trash2 } from 'lucide-react';
import type { OwnerFigures } from '@/lib/types';
import { formatMonth, formatRs } from '@/lib/format';
import { deleteOwnerFiguresAction, saveOwnerFiguresAction } from '@/app/actions/profit';
import { actionFailed } from '@/lib/action-failed';
import { Field, FormError, buttonClass, inputClass } from './ui';

interface OwnerFiguresFormProps {
  month: string; // YYYY-MM
  saved: OwnerFigures | null; // entered for this month
  earlier: OwnerFigures | null; // the latest entered before it: fills the form until this month has its own
}

/** Cash and bank, machinery and prepaid at the end of a month: the figures the app does not keep */
export function OwnerFiguresForm({ month, saved, earlier }: OwnerFiguresFormProps) {
  const router = useRouter();
  const start = saved ?? earlier;
  const [cashBank, setCashBank] = useState(start ? String(start.cash_bank) : '');
  const [machinery, setMachinery] = useState(start ? String(start.machinery) : '');
  const [prepaid, setPrepaid] = useState(start ? String(start.prepaid) : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  // Until the month has its own figures, saving the ones carried over is a change too
  const changed = !saved
    ? cashBank !== '' || machinery !== '' || prepaid !== ''
    : cashBank !== String(saved.cash_bank) || machinery !== String(saved.machinery) || prepaid !== String(saved.prepaid);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const result = await saveOwnerFiguresAction(month, { cash_bank: cashBank, machinery, prepaid }).catch(actionFailed);
    setBusy(false);
    if (!result.success) return setError(result.error);
    setDone(true);
    router.refresh();
  };

  const remove = async () => {
    if (!window.confirm(`Remove the figures saved for ${formatMonth(month)}? The report then uses the latest earlier month's, if any.`)) return;
    setError(null);
    setBusy(true);
    const result = await deleteOwnerFiguresAction(month).catch(actionFailed);
    setBusy(false);
    if (!result.success) return setError(result.error);
    router.refresh(); // the page then starts the form afresh
  };

  const money = (id: string, value: string, set: (v: string) => void) => (
    <div className="relative">
      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-zinc-500">Rs.</span>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        step="any"
        placeholder="0"
        value={value}
        onChange={(e) => {
          set(e.target.value);
          setDone(false);
        }}
        className={`${inputClass} pl-10 font-medium`}
      />
    </div>
  );

  return (
    <form onSubmit={submit} className="space-y-3" noValidate>
      <FormError message={error} />
      <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-2 gap-3 items-end">
        <Field label="Cash and bank" htmlFor="cash_bank">
          {money('cash_bank', cashBank, setCashBank)}
        </Field>
        <Field label="Machinery and containers" htmlFor="machinery">
          {money('machinery', machinery, setMachinery)}
        </Field>
        <Field label="Prepaid (advance rent)" htmlFor="prepaid">
          {money('prepaid', prepaid, setPrepaid)}
        </Field>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy || !changed} className={buttonClass('primary', 'flex-1 sm:flex-none sm:min-w-24')}>
          {busy ? 'Saving…' : done && !changed ? <><Check className="w-4 h-4" /> Saved</> : 'Save'}
        </button>
        {saved && (
          <button type="button" onClick={remove} disabled={busy} className={buttonClass('secondary', 'flex-1 sm:flex-none text-rose-700 hover:text-rose-800 hover:bg-rose-50')}>
            <Trash2 className="w-4 h-4" />
            Remove
          </button>
        )}
      </div>
      <p className="text-xs text-zinc-500">
        {saved
          ? `Saved for ${formatMonth(month)}. Change them and save, or remove them.`
          : earlier
          ? `Not saved for ${formatMonth(month)} yet: the report uses ${formatMonth(earlier.month)}'s figures, filled in here. Change them if needed and save.`
          : `Cash in hand and in the bank at the end of ${formatMonth(month)} (below 0 when the bank is overdrawn), and what the machinery is worth.`}{' '}
        Prepaid: advance rent (or other payments) for months still to come, as left at the month end; it goes down each month as it is used.
        Empty drums and cans go in the stock count, as packing material.
      </p>
    </form>
  );
}

/** Every month with figures typed in, newest first: open one to change it, or remove it */
export function SavedFiguresList({ list, current, query }: { list: OwnerFigures[]; current: string; query?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const remove = async (f: OwnerFigures) => {
    if (!window.confirm(`Remove the figures saved for ${formatMonth(f.month)}?`)) return;
    setError(null);
    setBusy(f.month);
    const result = await deleteOwnerFiguresAction(f.month).catch(actionFailed);
    setBusy(null);
    if (!result.success) return setError(result.error);
    router.refresh();
  };

  if (!list.length) return null;
  return (
    <div className="space-y-2">
      <FormError message={error} />
      <ul className="divide-y divide-zinc-100 rounded-lg border border-zinc-200">
        {list.map((f) => (
          <li key={f.month} className={`flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm ${f.month === current ? 'bg-sky-50/70' : ''}`}>
            <span className="w-24 font-medium text-zinc-900">{formatMonth(f.month)}</span>
            <span className="flex-1 min-w-[10rem] text-zinc-600 tabular-nums">
              Cash {f.cash_bank < 0 ? `(${formatRs(-f.cash_bank)})` : formatRs(f.cash_bank)} · Machinery {formatRs(f.machinery)} · Prepaid{' '}
              {formatRs(f.prepaid)}
            </span>
            <span className="flex items-center gap-1">
              {f.month !== current && (
                <Link
                  href={`/financial-position?month=${f.month}${query ? `&${query}` : ''}#figures`}
                  className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100"
                  aria-label={`Edit the figures for ${formatMonth(f.month)}`}
                  title="Edit"
                >
                  <Pencil className="w-4 h-4" />
                </Link>
              )}
              <button
                type="button"
                onClick={() => remove(f)}
                disabled={busy !== null}
                className="p-1.5 rounded-md text-zinc-500 hover:text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                aria-label={`Remove the figures for ${formatMonth(f.month)}`}
                title="Remove"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
