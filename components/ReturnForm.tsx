'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { formatDate, formatRs, getTodayDateStr } from '@/lib/format';
import { getCustomerSalesAction } from '@/app/actions/payments';
import { addReturnAction, getReturnCostAction, updateReturnAction } from '@/app/actions/returns';
import { Payment, SaleOption } from '@/lib/types';
import { ContactKind, SIDES } from '@/lib/contacts';
import { Field, FormError, inputClass } from './ui';
import { FormFooter, NoContactsYet } from './SaleForm';
import { actionFailed } from '@/lib/action-failed';
import { Select, SelectOption } from './Select';
import type { PaymentCustomerOption } from './PaymentForm';

interface ReturnFormProps {
  kind: ContactKind; // customer: goods a customer returned; vendor: goods you returned to a vendor
  customers: PaymentCustomerOption[];
  preselectedCustomerId?: string;
  initialSales?: SaleOption[]; // bills of the preselected (or edited) party
  cancelHref: string;
  entry?: Payment; // editing this return
  products?: string[]; // saved product names, offered as suggestions
}

const REASONS = ['Damaged', 'Wrong item', 'Excess quantity', 'Quality issue', 'Rate difference'];
const UNITS = ['kg', 'ton', 'bag', 'pcs', 'truck', 'litre', 'can', 'ft', 'sqft'];
const rateOf = (s: SaleOption) => (s.quantity > 0 ? Math.round((s.amount / s.quantity) * 100) / 100 : 0);

function billOption(s: SaleOption): SelectOption {
  const qty = s.quantity ? ` · ${s.quantity} ${s.unit}` : '';
  return {
    value: s.id,
    label: s.material,
    description: `${formatDate(s.sale_date)}${qty} · ${formatRs(s.amount)}`,
    meta: s.outstanding > 0 ? `${formatRs(s.outstanding)} due` : 'Paid',
  };
}

export function ReturnForm({ kind, customers, preselectedCustomerId, initialSales, cancelHref, entry, products = [] }: ReturnFormProps) {
  const router = useRouter();
  const terms = SIDES[kind];
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const initialCustomerId = entry?.customer_id ?? (preselectedCustomerId || '');
  const [customerId, setCustomerId] = useState(initialCustomerId);
  const [returnDate, setReturnDate] = useState(entry?.payment_date ?? getTodayDateStr());
  const [amount, setAmount] = useState(entry ? String(entry.amount) : '');
  const [reason, setReason] = useState(entry?.notes ?? '');
  const [saleId, setSaleId] = useState(entry?.sale_id ?? '');
  // What was returned: with a quantity and rate the amount is quantity x rate
  const [product, setProduct] = useState(entry?.return_material ?? '');
  const [quantity, setQuantity] = useState(entry?.return_quantity ? String(entry.return_quantity) : '');
  const [unit, setUnit] = useState(entry?.return_unit ?? 'kg');
  const [rate, setRate] = useState(entry?.return_rate !== null && entry?.return_rate !== undefined ? String(entry.return_rate) : '');
  const [rateNote, setRateNote] = useState<string | null>(null);
  // Customer returns: what one unit of the goods cost you. Filled in (the linked sale's cost, else
  // the product's cost on the return date) until it is typed; the profit taken back is amount - cost.
  const hasSavedCost = entry?.return_cost_rate !== null && entry?.return_cost_rate !== undefined;
  const [cost, setCost] = useState(hasSavedCost ? String(entry!.return_cost_rate) : '');
  const [costSource, setCostSource] = useState<'auto' | 'typed'>(hasSavedCost ? 'typed' : 'auto');
  const [costNote, setCostNote] = useState<string | null>(hasSavedCost ? 'Saved with this return' : null);
  const costRequest = useRef(0);
  const [billsByParty, setBillsByParty] = useState<Record<string, SaleOption[]>>(
    initialCustomerId && initialSales ? { [initialCustomerId]: initialSales } : {}
  );
  const [loadingBills, setLoadingBills] = useState(false);
  const latestRequest = useRef('');

  const parsedQty = Number(quantity) || 0;
  const parsedRate = Number(rate) || 0;
  const detailed = quantity.trim() !== '' || rate.trim() !== '';
  const computed = Math.round(parsedQty * parsedRate * 100) / 100;
  const parsedAmount = detailed ? computed : Number(amount) || 0;
  const selected = customers.find((c) => c.id === customerId);
  const bills = customerId ? billsByParty[customerId] : undefined;
  const withCost = kind === 'customer';
  const parsedCost = cost.trim() === '' ? null : Number(cost);
  const profitBack = detailed && parsedCost !== null && Number.isFinite(parsedCost) ? Math.round((computed - parsedQty * parsedCost) * 100) / 100 : null;

  // Fill the cost in from the product, unit, date and linked sale, unless it was typed
  useEffect(() => {
    if (!withCost || costSource === 'typed') return;
    const request = ++costRequest.current;
    const timer = setTimeout(async () => {
      const result = product.trim() && customerId
        ? await getReturnCostAction({ customerId, material: product, unit, date: returnDate, saleId: saleId || null })
        : { success: true as const, cost: null };
      if (request !== costRequest.current) return;
      const found = result.success ? result.cost : null;
      setCost(found ? String(found.value) : '');
      setCostNote(found ? found.note : product.trim() ? 'No cost saved for this product yet' : null);
    }, 300);
    return () => clearTimeout(timer);
  }, [withCost, costSource, customerId, product, unit, returnDate, saleId]);

  /** Fills the unit and rate from a sale of the product (the linked one, else the latest) */
  const fillFromSale = (sale: SaleOption | undefined) => {
    if (!sale) return;
    setUnit(sale.unit || 'kg');
    const r = rateOf(sale);
    if (r > 0) {
      setRate(String(r));
      setRateNote(`Rate of the ${terms.entry} on ${formatDate(sale.sale_date)}`);
    }
  };

  const handleSaleChange = (id: string) => {
    setSaleId(id);
    const sale = bills?.find((b) => b.id === id);
    if (!sale) return;
    setProduct(sale.material);
    fillFromSale(sale);
  };

  const handleProductChange = (value: string) => {
    setProduct(value);
    if (rate.trim() && !rateNote) return; // a typed rate stays
    const latest = [...(bills ?? [])]
      .filter((b) => b.material.trim().toLowerCase() === value.trim().toLowerCase())
      .sort((a, b) => b.sale_date.localeCompare(a.sale_date))[0];
    fillFromSale(latest);
  };

  const handlePartyChange = async (id: string) => {
    setCustomerId(id);
    setSaleId('');
    if (!id || billsByParty[id]) return;
    latestRequest.current = id;
    setLoadingBills(true);
    const result = await getCustomerSalesAction(id, kind);
    if (latestRequest.current !== id) return;
    setLoadingBills(false);
    if (result.success) setBillsByParty((prev) => ({ ...prev, [id]: result.sales }));
    else setErrorMsg(result.error);
  };

  if (customers.length === 0) return <NoContactsYet kind={kind} />;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!customerId) return setErrorMsg(`Please select a ${terms.one}.`);
    if (detailed && (parsedQty <= 0 || rate.trim() === '' || parsedRate < 0)) return setErrorMsg('Enter both the quantity and the rate (or clear both).');
    if (detailed && !product.trim()) return setErrorMsg('Please enter the product returned.');
    if (withCost && parsedCost !== null && (!Number.isFinite(parsedCost) || parsedCost < 0)) return setErrorMsg('The cost price cannot be negative.');
    if (parsedAmount <= 0) return setErrorMsg('The return amount must be greater than 0.');
    if (reason.trim().length < 2) return setErrorMsg('Please enter the reason for the return.');

    setIsSubmitting(true);
    const formData = new FormData();
    formData.append('kind', kind);
    formData.append('customer_id', customerId);
    formData.append('return_date', returnDate);
    formData.append('amount', String(parsedAmount));
    formData.append('reason', reason.trim());
    if (saleId) formData.append('sale_id', saleId);
    if (product.trim()) formData.append('material', product.trim());
    if (detailed) {
      formData.append('quantity', String(parsedQty));
      formData.append('unit', unit.trim() || 'kg');
      formData.append('rate', String(parsedRate));
      if (withCost && parsedCost !== null) formData.append('cost_rate', String(parsedCost));
    }

    const result = entry ? await updateReturnAction(entry.id, formData).catch(actionFailed) : await addReturnAction(formData).catch(actionFailed);
    if (result.success) {
      router.push(`${terms.base}/${customerId}`);
      router.refresh();
    } else {
      setIsSubmitting(false);
      setErrorMsg(result.error || 'Failed to save the return.');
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
              onChange={handlePartyChange}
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
        <Field label="Return date" htmlFor="return_date" className={preselectedCustomerId ? 'sm:col-span-3 sm:max-w-[13rem]' : ''}>
          <input
            id="return_date"
            type="date"
            value={returnDate}
            onChange={(e) => setReturnDate(e.target.value)}
            className={inputClass}
            required
          />
        </Field>
      </div>

      {customerId && (
        <Field
          label={`Returned from ${terms.entry}`}
          htmlFor="sale"
          optional
          hint={loadingBills ? `Loading ${terms.entry}s…` : bills?.length === 0 ? `No ${terms.entry}s yet` : undefined}
        >
          <Select
            id="sale"
            value={saleId}
            onChange={handleSaleChange}
            disabled={loadingBills || !bills?.length}
            searchPlaceholder="Search material or date…"
            options={[
              { value: '', label: `Not linked to a ${terms.entry}`, description: `Taken off the oldest unpaid ${terms.entry}s first` },
              ...(bills ?? []).map(billOption),
            ]}
          />
        </Field>
      )}

      <datalist id="return-products">
        {[...new Set([...(bills ?? []).map((b) => b.material), ...products])].map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
      <datalist id="return-units">
        {UNITS.map((u) => (
          <option key={u} value={u} />
        ))}
      </datalist>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Field label="Product returned" htmlFor="material" className="col-span-2 sm:col-span-4">
          <input
            id="material"
            type="text"
            list="return-products"
            autoComplete="off"
            maxLength={80}
            placeholder="e.g. SI Tech Lam White"
            value={product}
            onChange={(e) => handleProductChange(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Quantity" htmlFor="quantity">
          <input
            id="quantity"
            type="number"
            inputMode="decimal"
            step="any"
            min="0"
            placeholder="0"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Unit" htmlFor="unit">
          <input
            id="unit"
            type="text"
            list="return-units"
            maxLength={20}
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Rate (Rs.)" htmlFor="rate" hint={unit ? `per ${unit}` : undefined} className="col-span-2 sm:col-span-2">
          <input
            id="rate"
            type="number"
            inputMode="decimal"
            step="any"
            min="0"
            placeholder="0"
            value={rate}
            onChange={(e) => {
              setRate(e.target.value);
              setRateNote(null);
            }}
            className={inputClass}
          />
          {rateNote && <p className="text-xs text-zinc-500">{rateNote}</p>}
        </Field>
        {withCost && (
          <Field label="Cost price (Rs.)" htmlFor="return_cost" hint={unit ? `per ${unit}` : undefined} className="col-span-2 sm:col-span-2">
            <input
              id="return_cost"
              type="number"
              inputMode="decimal"
              step="any"
              min="0"
              placeholder="0"
              value={cost}
              onChange={(e) => {
                setCost(e.target.value);
                setCostSource(e.target.value.trim() === '' ? 'auto' : 'typed');
                setCostNote(null);
              }}
              className={inputClass}
            />
            {costNote && <p className="text-xs text-zinc-500">{costNote}</p>}
            {profitBack !== null && (
              <p className="text-xs text-zinc-500">
                Profit taken back: <span className="font-medium text-zinc-900 tabular-nums">{formatRs(profitBack)}</span> (not shown to the customer)
              </p>
            )}
          </Field>
        )}
      </div>

      <Field
        label="Amount returned"
        htmlFor="amount"
        hint={detailed ? `${quantity || 0} ${unit} × Rs. ${rate || 0}` : 'Or enter only the value of the goods returned'}
      >
        {detailed ? (
          <div className="h-10 px-3 rounded-lg bg-zinc-50 border border-zinc-200 text-sm font-semibold text-zinc-900 flex items-center tabular-nums sm:max-w-xs">
            {formatRs(computed)}
          </div>
        ) : (
          <div className="relative sm:max-w-xs">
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
        )}
      </Field>

      <Field label="Reason" htmlFor="reason">
        <input
          id="reason"
          type="text"
          maxLength={200}
          placeholder="Why the goods were returned"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className={inputClass}
          required
        />
        <div className="flex flex-wrap gap-1.5 pt-1">
          {REASONS.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setReason(r)}
              className={`h-7 px-2.5 rounded-full border text-xs font-medium ${
                reason === r ? 'border-emerald-500 bg-emerald-50 text-emerald-800' : 'border-zinc-200 text-zinc-600 hover:border-zinc-300'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </Field>

      <p className="text-xs text-zinc-500">
        {kind === 'vendor'
          ? `Lowers what you owe ${selected?.name ?? 'the vendor'}. It is shown as a return, not as a payment made.`
          : `Lowers what ${selected?.name ?? 'the customer'} owes you. It is shown as a return, not as a payment received.`}
      </p>

      <FormFooter
        cancelHref={cancelHref}
        isSubmitting={isSubmitting}
        label={entry ? `Save changes · ${formatRs(parsedAmount)}` : `Save return · ${formatRs(parsedAmount)}`}
      />
    </form>
  );
}
