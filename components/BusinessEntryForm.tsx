'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Trash2 } from 'lucide-react';
import { BusinessEntry, BusinessEntryKind } from '@/lib/types';
import { formatMonth, formatRs, getTodayDateStr, shiftMonth } from '@/lib/format';
import { ENTRY_TERMS } from '@/lib/profit';
import { deleteBusinessEntryAction, saveBusinessEntryAction } from '@/app/actions/profit';
import { actionFailed } from '@/lib/action-failed';
import { Field, FormError, buttonClass, inputClass } from './ui';
import { FormFooter } from './SaleForm';

interface BusinessEntryFormProps {
  kind: BusinessEntryKind;
  entry?: BusinessEntry; // editing this entry
  categories: string[]; // categories used before, shown as quick picks
}

const DEFAULT_CATEGORIES = ['Salaries', 'Rent', 'Electricity', 'Gas', 'Fuel & transport', 'Labour', 'Repairs', 'Packing', 'Office'];
const KINDS: BusinessEntryKind[] = ['expense', 'investment', 'withdrawal', 'asset', 'advance'];

// The category field of the kinds that have one
const CATEGORY_FIELD: Partial<Record<BusinessEntryKind, { label: string; placeholder: string; picks?: string[]; missing: string }>> = {
  expense: { label: 'Category', placeholder: 'e.g. Rent', missing: 'Please choose or type the expense category.' },
  asset: {
    label: 'What is it?',
    placeholder: 'e.g. Machinery',
    picks: ['Machinery', 'Containers', 'Furniture and fittings', 'Vehicle', 'Computer'],
    missing: 'Please type what the asset is, e.g. Machinery.',
  },
  advance: { label: 'Paid ahead for', placeholder: 'e.g. Rent', picks: ['Rent', 'Salaries', 'Insurance'], missing: 'Please type what the advance is for, e.g. Rent.' },
};

const NOTE_PLACEHOLDER: Record<BusinessEntryKind, string> = {
  expense: 'e.g. October bill',
  investment: 'e.g. From personal savings',
  withdrawal: 'e.g. Household',
  asset: 'e.g. Bought from …',
  advance: 'e.g. Factory rent, Jan to Aug',
};

/** Adds or corrects an expense, owner investment or withdrawal, asset or advance */
export function BusinessEntryForm({ kind: initialKind, entry, categories }: BusinessEntryFormProps) {
  const router = useRouter();
  const [kind, setKind] = useState<BusinessEntryKind>(entry?.kind ?? initialKind);
  const [date, setDate] = useState(entry?.entry_date ?? getTodayDateStr());
  const [amount, setAmount] = useState(entry ? String(entry.amount) : '');
  const [category, setCategory] = useState(entry?.category ?? '');
  const [months, setMonths] = useState(entry?.months ? String(entry.months) : '');
  const [notes, setNotes] = useState(entry?.notes ?? '');
  const [busy, setBusy] = useState<'save' | 'delete' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const terms = ENTRY_TERMS[kind];
  const parsedAmount = Number(amount) || 0;
  const parsedMonths = Number(months);
  const monthsOk = Number.isInteger(parsedMonths) && parsedMonths >= 1 && parsedMonths <= 120;
  const field = CATEGORY_FIELD[kind];
  const picks = [...new Set([...(field?.picks ?? [...categories, ...DEFAULT_CATEGORIES])].map((c) => c.trim()).filter(Boolean))].slice(0, 14);
  const firstMonth = date.slice(0, 7);
  const backHref = `/expenses?month=${date.slice(0, 7)}`;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (parsedAmount <= 0) return setError('The amount must be greater than 0.');
    if (field && !category.trim()) return setError(field.missing);
    if (kind === 'advance' && !monthsOk) return setError('Please enter how many months the advance covers (1 to 120).');
    setBusy('save');
    const result = await saveBusinessEntryAction(entry?.id ?? null, {
      kind,
      entry_date: date,
      amount: parsedAmount,
      category: field ? category : null,
      months: kind === 'advance' ? parsedMonths : null,
      notes,
    }).catch(actionFailed);
    if (!result.success) {
      setBusy(null);
      return setError(result.error);
    }
    router.push(backHref);
    router.refresh();
  };

  const remove = async () => {
    if (!entry || !window.confirm(`Delete this ${ENTRY_TERMS[entry.kind].one} of ${formatRs(entry.amount)}? This cannot be undone.`)) return;
    setBusy('delete');
    setError(null);
    const result = await deleteBusinessEntryAction(entry.id).catch(actionFailed);
    if (!result.success) {
      setBusy(null);
      return setError(result.error);
    }
    router.push(`/expenses?month=${entry.entry_date.slice(0, 7)}`);
    router.refresh();
  };

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <FormError message={error} />

      <div>
        <div role="radiogroup" aria-label="Entry type" className="grid grid-cols-3 sm:grid-cols-5 gap-1 p-1 rounded-lg bg-zinc-100">
          {KINDS.map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={k === kind}
              onClick={() => setKind(k)}
              className={`h-9 sm:h-8 px-2 rounded-md text-sm font-medium ${k === kind ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600 hover:text-zinc-900'}`}
            >
              {ENTRY_TERMS[k].label}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-zinc-500">{terms.hint}</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field label={kind === 'advance' ? 'Date paid' : kind === 'asset' ? 'Date bought' : 'Date'} htmlFor="entry_date">
          <input id="entry_date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} required />
        </Field>
        <Field label="Amount" htmlFor="amount">
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-zinc-500">Rs.</span>
            <input
              id="amount"
              type="number"
              inputMode="decimal"
              step="any"
              min="0"
              placeholder="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className={`${inputClass} pl-10 font-medium`}
              required
            />
          </div>
        </Field>
      </div>

      {field && (
        <Field label={field.label} htmlFor="category">
          <input
            id="category"
            type="text"
            maxLength={60}
            placeholder={field.placeholder}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className={inputClass}
            required
          />
          <div className="flex flex-wrap gap-1.5 pt-1">
            {picks.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                aria-pressed={category.trim().toLowerCase() === c.toLowerCase()}
                className={`h-7 px-2.5 rounded-full border text-xs font-medium ${
                  category.trim().toLowerCase() === c.toLowerCase()
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                    : 'border-zinc-200 text-zinc-600 hover:border-zinc-300'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </Field>
      )}

      {kind === 'advance' && (
        <Field label="Months it covers" htmlFor="months">
          <input
            id="months"
            type="number"
            inputMode="numeric"
            step="1"
            min="1"
            max="120"
            placeholder="e.g. 8"
            value={months}
            onChange={(e) => setMonths(e.target.value)}
            className={`${inputClass} sm:w-40`}
            required
          />
          {monthsOk && parsedAmount > 0 && (
            <p className="text-xs text-zinc-600">
              {formatRs(Math.round((parsedAmount / parsedMonths) * 100) / 100)} a month counts as {category.trim() || 'its'} expense
              {parsedMonths === 1
                ? ` in ${formatMonth(firstMonth)}`
                : `, ${formatMonth(firstMonth)} to ${formatMonth(shiftMonth(firstMonth, parsedMonths - 1))}`}
              . Don&apos;t also add these months&apos; {category.trim().toLowerCase() || 'payments'} as expenses.
            </p>
          )}
        </Field>
      )}

      <Field label="Note" htmlFor="notes" optional>
        <input
          id="notes"
          type="text"
          maxLength={200}
          placeholder={NOTE_PLACEHOLDER[kind]}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className={inputClass}
        />
      </Field>

      {entry && (
        <button type="button" onClick={remove} disabled={busy !== null} className={buttonClass('ghost', 'text-rose-700 hover:text-rose-800 hover:bg-rose-50')}>
          <Trash2 className="w-4 h-4" />
          {busy === 'delete' ? 'Deleting…' : `Delete ${terms.one}`}
        </button>
      )}

      <FormFooter
        cancelHref={entry ? `/expenses?month=${entry.entry_date.slice(0, 7)}` : '/expenses'}
        isSubmitting={busy === 'save'}
        label={entry ? `Save changes · ${formatRs(parsedAmount)}` : `${terms.save} · ${formatRs(parsedAmount)}`}
      />
    </form>
  );
}
