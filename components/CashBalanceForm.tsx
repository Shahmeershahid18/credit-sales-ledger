'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check } from 'lucide-react';
import type { CashBalance } from '@/lib/types';
import { formatMonth, formatRs } from '@/lib/format';
import { saveCashBalanceAction } from '@/app/actions/profit';
import { actionFailed } from '@/lib/action-failed';
import { Field, FormError, buttonClass, inputClass } from './ui';

interface CashBalanceFormProps {
  month: string; // YYYY-MM
  saved: CashBalance | null; // entered for this month
}

/** The cash in hand and bank balance at the end of a month, counted by the owner */
export function CashBalanceForm({ month, saved }: CashBalanceFormProps) {
  const router = useRouter();
  const [cash, setCash] = useState(saved ? String(saved.cash) : '');
  const [bank, setBank] = useState(saved ? String(saved.bank) : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const changed = cash !== (saved ? String(saved.cash) : '') || bank !== (saved ? String(saved.bank) : '');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const result = await saveCashBalanceAction(month, { cash, bank }).catch(actionFailed);
    setBusy(false);
    if (!result.success) return setError(result.error);
    setDone(true);
    router.refresh();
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
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3 items-end">
        <Field label="Cash in hand" htmlFor="cash">
          {money('cash', cash, setCash)}
        </Field>
        <Field label="Bank balance" htmlFor="bank">
          {money('bank', bank, setBank)}
        </Field>
        <button type="submit" disabled={busy || !changed} className={buttonClass('primary', 'h-10 w-full sm:w-auto')}>
          {busy ? 'Saving…' : done && !changed ? <><Check className="w-4 h-4" /> Saved</> : 'Save'}
        </button>
      </div>
      <p className="text-xs text-zinc-500">
        Count them at the end of {formatMonth(month)}. A bank account that is overdrawn goes in below 0.
        {saved && ` Saved: ${formatRs(saved.cash + saved.bank)} in all.`} Empty both and save to remove them.
      </p>
    </form>
  );
}
