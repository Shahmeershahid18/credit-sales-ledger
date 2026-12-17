'use client';

import React, { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { formatDate, formatRs, getTodayDateStr } from '@/lib/format';
import { addPaymentAction, getCustomerSalesAction, updatePaymentAction } from '@/app/actions/payments';
import { Payment, PaymentMethod, SaleOption } from '@/lib/types';
import { ContactKind, SIDES } from '@/lib/contacts';
import { Field, FormError, Segmented, inputClass } from './ui';
import { actionFailed } from '@/lib/action-failed';
import { FormFooter, NoContactsYet } from './SaleForm';
import { Select, SelectOption } from './Select';

export type PaymentCustomerOption = { id: string; name: string; outstanding: number; overdue: number };

interface PaymentFormProps {
  kind: ContactKind; // customer: payment received; vendor: payment made
  customers: PaymentCustomerOption[];
  preselectedCustomerId?: string;
  initialSales?: SaleOption[]; // sales of the preselected customer, or of the edited payment's
  cancelHref: string;
  entry?: Payment; // editing this payment
}

function saleOption(s: SaleOption): SelectOption {
  const qty = s.quantity ? ` · ${s.quantity} ${s.unit}` : '';
  return {
    value: s.id,
    label: s.material,
    description: `${formatDate(s.sale_date)}${qty} · ${formatRs(s.amount)}`,
    meta: s.outstanding > 0 ? `${formatRs(s.outstanding)} due` : 'Paid',
    disabled: s.outstanding <= 0,
  };
}

export function PaymentForm({ kind, customers, preselectedCustomerId, initialSales, cancelHref, entry }: PaymentFormProps) {
  const router = useRouter();
  const terms = SIDES[kind];
  const notLinked: SelectOption = {
    value: '',
    label: `Not linked to a ${terms.entry}`,
    description: `Applied to the oldest unpaid ${terms.entry}s first`,
  };
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const initialCustomerId = entry?.customer_id ?? (preselectedCustomerId || '');
  const [customerId, setCustomerId] = useState(initialCustomerId);
  const [paymentDate, setPaymentDate] = useState(entry?.payment_date ?? getTodayDateStr());
  const [amount, setAmount] = useState(entry ? String(entry.amount) : '');
  const [method, setMethod] = useState<PaymentMethod>(entry?.method ?? 'cash');
  const [notes, setNotes] = useState(entry?.notes ?? '');
  const [saleId, setSaleId] = useState(entry?.sale_id ?? '');
  const [salesByCustomer, setSalesByCustomer] = useState<Record<string, SaleOption[]>>(
    initialCustomerId && initialSales ? { [initialCustomerId]: initialSales } : {}
  );
  const [loadingSales, setLoadingSales] = useState(false);
  const latestRequest = useRef('');

  const parsedAmount = Number(amount) || 0;
  const selected = customers.find((c) => c.id === customerId);
  const customerSales = customerId ? salesByCustomer[customerId] : undefined;
  const selectedSale = customerSales?.find((s) => s.id === saleId);

  const handleCustomerChange = async (id: string) => {
    setCustomerId(id);
    setSaleId('');
    if (!id || salesByCustomer[id]) return;

    latestRequest.current = id;
    setLoadingSales(true);
    const result = await getCustomerSalesAction(id, kind);
    if (latestRequest.current !== id) return; // a different customer was picked meanwhile
    setLoadingSales(false);
    if (result.success) {
      setSalesByCustomer((prev) => ({ ...prev, [id]: result.sales }));
    } else {
      setErrorMsg(result.error);
    }
  };

  const handleSaleChange = (id: string) => {
    setSaleId(id);
    const sale = customerSales?.find((s) => s.id === id);
    if (sale && sale.outstanding > 0) setAmount(String(sale.outstanding));
  };

  if (customers.length === 0) {
    return <NoContactsYet kind={kind} />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!customerId) return setErrorMsg(`Please select a ${terms.one}.`);
    if (parsedAmount <= 0) return setErrorMsg('Payment amount must be greater than 0.');

    setIsSubmitting(true);
    const formData = new FormData();
    formData.append('kind', kind);
    formData.append('customer_id', customerId);
    formData.append('payment_date', paymentDate);
    formData.append('amount', String(parsedAmount));
    formData.append('method', method);
    if (saleId) formData.append('sale_id', saleId);
    if (notes.trim()) formData.append('notes', notes);

    const result = entry ? await updatePaymentAction(entry.id, formData).catch(actionFailed) : await addPaymentAction(formData).catch(actionFailed);

    if (result.success) {
      router.push(`${terms.base}/${customerId}`);
      router.refresh();
    } else {
      setIsSubmitting(false);
      setErrorMsg(result.error || 'Failed to record payment.');
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      <FormError message={errorMsg} />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {!preselectedCustomerId && (
          <Field label={terms.One} htmlFor="customer" className="sm:col-span-2">
            <Select
              id="customer"
              value={customerId}
              onChange={handleCustomerChange}
              placeholder={`Select ${terms.one}…`}
              searchPlaceholder={`Search ${terms.many}…`}
              options={customers.map((c) => ({
                value: c.id,
                label: c.name,
                meta: c.outstanding > 0 ? `${formatRs(c.outstanding)} due` : 'No balance',
              }))}
            />
          </Field>
        )}
        <Field label="Payment date" htmlFor="payment_date" className={preselectedCustomerId ? 'sm:col-span-3 sm:max-w-[13rem]' : ''}>
          <input
            id="payment_date"
            type="date"
            value={paymentDate}
            onChange={(e) => setPaymentDate(e.target.value)}
            className={inputClass}
            required
          />
        </Field>
      </div>

      {/* While editing, the party's balance already includes this payment, so it is not shown */}
      {selected && selected.id !== entry?.customer_id && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg bg-zinc-50 border border-zinc-200 text-sm">
          <span className="text-zinc-600">
            {terms.balanceLabel} <span className="font-semibold text-zinc-900 tabular-nums whitespace-nowrap">{formatRs(selected.outstanding)}</span>
            {selected.overdue > 0 && (
              <>
                {' · '}Overdue <span className="font-semibold text-rose-700 tabular-nums whitespace-nowrap">{formatRs(selected.overdue)}</span>
              </>
            )}
          </span>
          {selected.outstanding > 0 && (
            <button
              type="button"
              onClick={() => {
                setSaleId('');
                setAmount(String(selected.outstanding));
              }}
              className="text-sm font-medium text-emerald-700 hover:text-emerald-800"
            >
              {terms.payFull}
            </button>
          )}
        </div>
      )}

      {customerId && (
        <Field
          label={`For ${terms.entry}`}
          htmlFor="sale"
          optional
          hint={loadingSales ? `Loading ${terms.entry}s…` : customerSales?.length === 0 ? `No ${terms.entry}s yet` : undefined}
        >
          <Select
            id="sale"
            value={saleId}
            onChange={handleSaleChange}
            disabled={loadingSales || !customerSales?.length}
            searchPlaceholder="Search material or date…"
            options={[notLinked, ...(customerSales ?? []).map(saleOption)]}
          />
        </Field>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field label={terms.amountLabel} htmlFor="amount">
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
        <Field label="Method">
          <Segmented<PaymentMethod>
            ariaLabel="Payment method"
            value={method}
            onChange={setMethod}
            options={[
              { label: 'Cash', value: 'cash' },
              { label: 'Bank', value: 'bank' },
              { label: 'Cheque', value: 'cheque' },
            ]}
          />
        </Field>
      </div>

      <Field label="Reference" htmlFor="notes" optional>
        <input
          id="notes"
          type="text"
          placeholder={method === 'cheque' ? 'Cheque number and bank' : method === 'bank' ? 'Transaction ID' : kind === 'vendor' ? 'Paid by, receipt no.' : 'Received by, receipt no.'}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className={inputClass}
        />
      </Field>

      <p className="text-xs text-zinc-500">
        {selectedSale
          ? `Applied to the ${selectedSale.material} ${terms.entry} of ${formatDate(selectedSale.sale_date)} first; any extra goes to the oldest unpaid ${terms.entry}s.`
          : `Applied to the oldest unpaid ${terms.entry}s first.`}
      </p>

      <FormFooter
        cancelHref={cancelHref}
        isSubmitting={isSubmitting}
        variant="success"
        label={entry ? `Save changes · ${formatRs(parsedAmount)}` : `Save payment · ${formatRs(parsedAmount)}`}
      />
    </form>
  );
}
