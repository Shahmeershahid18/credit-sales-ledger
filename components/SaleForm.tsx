'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { formatRs, getTodayDateStr, calculateDueDate, formatDate } from '@/lib/format';
import { addSaleAction, updateSaleAction } from '@/app/actions/sales';
import { getCustomerRatesAction } from '@/app/actions/profit';
import { pricePer, type CustomerRate } from '@/lib/profit';
import { Check, Loader2, UserPlus, Plus } from 'lucide-react';
import { CreditSale, Material } from '@/lib/types';
import { ContactKind, SIDES } from '@/lib/contacts';
import { Field, FormError, Segmented, buttonClass, inputClass } from './ui';
import { actionFailed } from '@/lib/action-failed';
import { MaterialPills } from './MaterialPills';
import { Select } from './Select';

export type CustomerOption = { id: string; name: string; phone?: string | null };

interface SaleFormProps {
  kind: ContactKind; // customer: credit sale; vendor: credit purchase
  customers: CustomerOption[];
  materials: Material[];
  materialsAvailable: boolean;
  preselectedCustomerId?: string;
  cancelHref: string;
  entry?: CreditSale; // editing this sale or purchase
  linkedPayments?: number; // payments recorded against `entry`
  customerRates?: Record<string, CustomerRate>; // sales: the preselected (or edited) customer's own and last rates
  productCosts?: Record<string, { value: number; unit: string; date: string }>; // sales: each product's latest saved cost
}

const BASE_UNITS = ['bag', 'ton', 'kg', 'truck', 'pcs', 'ft', 'sqft', 'litre', 'can'];
type Term = 30 | 60 | 90 | 'custom';
const TERMS: Term[] = [30, 60, 90];

/**
 * The cost to fill in for one unit of a sale (in the sale's unit): the customer's own cost
 * price; else the most recent saved cost of the product (their last sale of it, or anyone's
 * if that is newer: costs change by date); else the product's general cost price
 */
function costFor(
  rate: CustomerRate | undefined,
  latest: { value: number; unit: string; date: string } | undefined,
  saved: Material | undefined,
  saleUnit: string,
  who: string
) {
  const c = rate?.cost;
  const theirs = c ? pricePer(c.value, c.unit, saleUnit) : null;
  if (c && c.source === 'own' && theirs !== null) return { value: String(theirs), note: `${who}'s cost price` };
  const newest = latest ? pricePer(latest.value, latest.unit, saleUnit) : null;
  const theirsIsNewer = c && theirs !== null && (newest === null || (c.date ?? '') >= (latest?.date ?? ''));
  if (c && theirs !== null && theirsIsNewer) return { value: String(theirs), note: `Cost of their last sale, ${formatDate(c.date)}` };
  if (latest && newest !== null) return { value: String(newest), note: `Latest cost of this product, ${formatDate(latest.date)}` };
  const general = saved && saved.cost_price !== null ? pricePer(saved.cost_price, saved.unit, saleUnit) : null;
  return general !== null ? { value: String(general), note: 'General cost price' } : null;
}

export function SaleForm({
  kind,
  customers,
  materials,
  materialsAvailable,
  preselectedCustomerId,
  cancelHref,
  entry,
  linkedPayments = 0,
  customerRates,
  productCosts,
}: SaleFormProps) {
  const router = useRouter();
  const terms = SIDES[kind];
  const rateOf = (m: Material) => (kind === 'vendor' ? m.purchase_rate : m.rate);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const savedTerm = entry && TERMS.includes(entry.credit_days as Term) ? (entry.credit_days as Term) : entry ? 'custom' : 30;
  const [customerId, setCustomerId] = useState(entry?.customer_id ?? (preselectedCustomerId || ''));
  const [saleDate, setSaleDate] = useState(entry?.sale_date ?? getTodayDateStr());
  const [material, setMaterial] = useState(entry?.material ?? '');
  const [quantity, setQuantity] = useState(entry ? String(entry.quantity) : '');
  const [unit, setUnit] = useState(entry?.unit || 'bag');
  const [rate, setRate] = useState(entry ? String(entry.rate) : '');
  const [term, setTerm] = useState<Term>(savedTerm);
  const [customDays, setCustomDays] = useState(savedTerm === 'custom' && entry ? String(entry.credit_days) : '');
  const [showNotes, setShowNotes] = useState(Boolean(entry?.notes));
  const [notes, setNotes] = useState(entry?.notes ?? '');
  const [materialList, setMaterialList] = useState(materials);
  // Sales: each customer's own rates (and last rates charged), loaded when the customer is picked
  const initialCustomer = entry?.customer_id ?? preselectedCustomerId ?? '';
  const [ratesByCustomer, setRatesByCustomer] = useState<Record<string, Record<string, CustomerRate>>>(
    initialCustomer && customerRates ? { [initialCustomer]: customerRates } : {}
  );
  // 'auto': the rate was filled in for this customer and product, and follows them; 'typed': entered by hand
  const [rateSource, setRateSource] = useState<'auto' | 'typed'>(entry ? 'typed' : 'auto');
  const [rateNote, setRateNote] = useState<string | null>(null);
  // Sales: what one unit cost you, saved with the sale. Filled in like the rate; an old sale
  // without a saved cost gets today's cost price when it is edited.
  // An older sale without a saved cost stays without one unless a cost is typed: its profit
  // already uses the product's cost on the nearest earlier date, which today's cost would replace
  const hasSavedCost = entry?.cost_rate !== null && entry?.cost_rate !== undefined;
  const [cost, setCost] = useState(kind === 'customer' && entry && hasSavedCost ? String(entry.cost_rate) : '');
  const [costSource, setCostSource] = useState<'auto' | 'typed'>(entry ? 'typed' : 'auto');
  const [costNote, setCostNote] = useState<string | null>(
    !entry || kind !== 'customer'
      ? null
      : hasSavedCost
      ? 'Saved with this sale'
      : 'Not saved with this sale. Profit uses the cost of this product on the nearest earlier date; type a cost to save one.'
  );
  const latestCustomer = useRef('');
  const movedFrom = entry && customerId !== entry.customer_id ? customers.find((c) => c.id === entry.customer_id) : undefined;

  const parsedQty = Number(quantity) || 0;
  const parsedRate = Number(rate) || 0;
  const amount = parsedQty * parsedRate;
  const parsedCost = cost.trim() === '' ? null : Number(cost);
  const margin = parsedCost !== null && !Number.isNaN(parsedCost) ? (parsedRate - parsedCost) * parsedQty : null;
  const creditDays = term === 'custom' ? Number(customDays) || 0 : term;
  const dueDate = calculateDueDate(saleDate, creditDays);
  const units = BASE_UNITS.includes(unit) ? BASE_UNITS : [...BASE_UNITS, unit];

  if (customers.length === 0) {
    return <NoContactsYet kind={kind} />;
  }

  const isNewMaterial =
    materialsAvailable &&
    material.trim() !== '' &&
    !materialList.some((m) => m.name.toLowerCase() === material.trim().toLowerCase());

  const customerName = (id: string) => customers.find((c) => c.id === id)?.name ?? 'this customer';

  /**
   * Fills the unit and rate for a product: on a sale, the customer's own rate, else the
   * last rate they were charged; otherwise the product's general rate
   */
  const applyRate = (name: string, forCustomer: string, rates = ratesByCustomer[forCustomer]): string => {
    const key = name.trim().toLowerCase();
    const own = kind === 'customer' ? rates?.[key]?.rate : null;
    const saved = materialList.find((m) => m.name.toLowerCase() === key);
    if (own) {
      setUnit(own.unit);
      setRate(String(own.value));
      setRateNote(own.source === 'own' ? `${customerName(forCustomer)}'s price` : `Last charged to ${customerName(forCustomer)}, ${formatDate(own.date)}`);
      setRateSource('auto');
      return own.unit;
    }
    if (saved) {
      setUnit(saved.unit);
      const savedRate = rateOf(saved);
      if (savedRate !== null) setRate(String(savedRate));
      setRateNote(savedRate !== null ? 'General rate' : null);
      setRateSource('auto');
      return saved.unit;
    }
    return unit;
  };

  /** Fills the cost of a sale (sales only), unless one was typed */
  const applyCost = (name: string, forCustomer: string, saleUnit: string, rates = ratesByCustomer[forCustomer], force = false) => {
    if (kind !== 'customer' || (!force && costSource === 'typed' && cost.trim())) return;
    const key = name.trim().toLowerCase();
    const found = costFor(rates?.[key], productCosts?.[key], materialList.find((m) => m.name.toLowerCase() === key), saleUnit, customerName(forCustomer));
    setCost(found?.value ?? '');
    setCostNote(found?.note ?? null);
    setCostSource('auto');
  };

  const pickMaterial = (m: Material) => {
    setMaterial(m.name);
    applyCost(m.name, customerId, applyRate(m.name, customerId));
  };

  const handleMaterialChange = (value: string) => {
    setMaterial(value);
    // Typing a saved material's full name fills its unit, and its rate and cost unless they were typed
    const match = materialList.find((m) => m.name.toLowerCase() === value.trim().toLowerCase());
    if (match) {
      let nextUnit = match.unit;
      if (!rate || rateSource === 'auto') nextUnit = applyRate(match.name, customerId);
      else setUnit(match.unit);
      applyCost(match.name, customerId, nextUnit);
    }
  };

  const handleUnitChange = (next: string) => {
    setUnit(next);
    if (material.trim()) applyCost(material, customerId, next);
  };

  const handleCustomerChange = async (id: string) => {
    setCustomerId(id);
    if (kind !== 'customer' || !id) return;
    let rates = ratesByCustomer[id];
    if (!rates) {
      latestCustomer.current = id;
      const result = await getCustomerRatesAction(id);
      if (latestCustomer.current !== id || !result.success) return;
      rates = result.rates;
      setRatesByCustomer((prev) => ({ ...prev, [id]: result.rates }));
    }
    // A rate and cost that were filled in follow the customer; typed ones stay
    if (!material.trim()) return;
    const nextUnit = rateSource === 'auto' || !rate ? applyRate(material, id, rates) : unit;
    applyCost(material, id, nextUnit, rates);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!customerId) return setErrorMsg(`Please select a ${terms.one}.`);
    if (!material.trim()) return setErrorMsg('Please enter the material.');
    if (parsedQty <= 0) return setErrorMsg('Quantity must be greater than 0.');
    if (parsedRate <= 0) return setErrorMsg('Rate must be greater than 0.');
    if (parsedCost !== null && (Number.isNaN(parsedCost) || parsedCost < 0)) return setErrorMsg('The cost price must be 0 or more.');
    if (term === 'custom' && (customDays.trim() === '' || !Number.isInteger(Number(customDays)) || Number(customDays) < 0)) {
      return setErrorMsg('Enter credit days as a whole number (0 or more).');
    }

    setIsSubmitting(true);
    const formData = new FormData();
    formData.append('kind', kind);
    formData.append('customer_id', customerId);
    formData.append('sale_date', saleDate);
    formData.append('material', material);
    formData.append('quantity', String(parsedQty));
    formData.append('unit', unit);
    formData.append('rate', String(parsedRate));
    formData.append('credit_days', String(creditDays));
    if (notes.trim()) formData.append('notes', notes);
    if (kind === 'customer' && parsedCost !== null) formData.append('cost_rate', String(parsedCost));

    const result = entry ? await updateSaleAction(entry.id, formData).catch(actionFailed) : await addSaleAction(formData).catch(actionFailed);

    if (result.success) {
      router.push(`${terms.base}/${customerId}`);
      router.refresh();
    } else {
      setIsSubmitting(false);
      setErrorMsg(result.error || `Failed to save ${terms.entry}.`);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      <FormError message={errorMsg} />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {!preselectedCustomerId && (
          <Field label={terms.One} htmlFor="customer" className="col-span-2 sm:col-span-3">
            <Select
              id="customer"
              value={customerId}
              onChange={handleCustomerChange}
              placeholder={`Select ${terms.one}…`}
              searchPlaceholder={`Search ${terms.many}…`}
              options={customers.map((c) => ({ value: c.id, label: c.name, description: c.phone ?? undefined }))}
            />
            {movedFrom && linkedPayments > 0 && (
              <p className="text-xs text-amber-700">
                {linkedPayments === 1 ? 'The payment recorded against this ' + terms.entry + ' stays' : `The ${linkedPayments} payments recorded against this ${terms.entry} stay`}{' '}
                with {movedFrom.name} and {linkedPayments === 1 ? 'goes' : 'go'} to its oldest unpaid {terms.entry}s.
              </p>
            )}
          </Field>
        )}
        <Field
          label={terms.entryDate}
          htmlFor="sale_date"
          className={preselectedCustomerId ? 'col-span-2 sm:col-span-4 sm:max-w-[13rem]' : 'col-span-2 sm:col-span-1'}
        >
          <input id="sale_date" type="date" value={saleDate} onChange={(e) => setSaleDate(e.target.value)} className={inputClass} required />
        </Field>

        <Field label="Material" htmlFor="material" className="col-span-2 sm:col-span-4">
          <MaterialPills
            materials={materialList}
            onMaterialsChange={setMaterialList}
            available={materialsAvailable}
            units={BASE_UNITS}
            selectedName={material}
            filterText={material}
            onPick={pickMaterial}
            side={kind}
          />
          <input
            id="material"
            type="text"
            autoComplete="off"
            placeholder="Pick above or type a material"
            value={material}
            onChange={(e) => handleMaterialChange(e.target.value)}
            className={inputClass}
            required
          />
          {isNewMaterial && <p className="text-xs text-zinc-500">New material. It will be saved as a pill for next time.</p>}
        </Field>
        <Field label="Unit" htmlFor="unit">
          <Select id="unit" value={unit} onChange={handleUnitChange} options={units.map((u) => ({ value: u, label: u }))} searchable={false} />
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
            required
          />
        </Field>
        <Field label="Rate (Rs.)" htmlFor="rate" hint={unit ? `per ${unit}` : undefined}>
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
              setRateSource('typed');
              setRateNote(null);
            }}
            className={inputClass}
            required
          />
          {rateNote && <p className="text-xs text-zinc-500">{rateNote}</p>}
        </Field>
        <Field label="Amount">
          <div className="h-10 px-3 rounded-lg bg-zinc-50 border border-zinc-200 text-sm font-semibold text-zinc-900 flex items-center tabular-nums">
            {formatRs(amount)}
          </div>
        </Field>

        {kind === 'customer' && (
          <>
            <Field label="Cost price (Rs.)" htmlFor="cost_rate" hint={unit ? `per ${unit}` : undefined} className="col-span-1">
              <input
                id="cost_rate"
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                placeholder="Not set"
                value={cost}
                onChange={(e) => {
                  setCost(e.target.value);
                  setCostSource('typed');
                  setCostNote(null);
                }}
                className={inputClass}
              />
              {costNote && <p className="text-xs text-zinc-500">{costNote}</p>}
            </Field>
            <Field label="Margin" className="col-span-1">
              <div
                className={`h-10 px-3 rounded-lg bg-zinc-50 border border-zinc-200 text-sm font-semibold flex items-center tabular-nums ${
                  margin === null ? 'text-zinc-400' : margin < 0 ? 'text-rose-700' : 'text-emerald-700'
                }`}
              >
                {margin === null ? '—' : `${formatRs(margin)}${amount > 0 ? ` (${Math.round((margin / amount) * 100)}%)` : ''}`}
              </div>
            </Field>
            <p className="col-span-2 self-end pb-2.5 text-xs text-zinc-500">
              Cost and margin are saved with this sale for your profit report only. They are never shown to the customer.
            </p>
          </>
        )}
      </div>

      <Field label="Credit term" hint={<>Due <span className="font-medium text-zinc-900">{formatDate(dueDate)}</span></>}>
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="sm:w-80">
            <Segmented<Term>
              ariaLabel="Credit term"
              value={term}
              onChange={setTerm}
              options={[
                { label: '30 days', value: 30 },
                { label: '60 days', value: 60 },
                { label: '90 days', value: 90 },
                { label: 'Custom', value: 'custom' },
              ]}
            />
          </div>
          {term === 'custom' && (
            <input
              type="number"
              inputMode="numeric"
              min="0"
              step="1"
              placeholder="Days"
              aria-label="Custom credit days"
              value={customDays}
              onChange={(e) => setCustomDays(e.target.value)}
              className={`${inputClass} sm:w-28`}
              autoFocus
            />
          )}
        </div>
      </Field>

      {showNotes ? (
        <Field label="Notes" htmlFor="notes" optional>
          <input
            id="notes"
            type="text"
            placeholder={terms.notesPlaceholder}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className={inputClass}
            autoFocus
          />
        </Field>
      ) : (
        <button type="button" onClick={() => setShowNotes(true)} className="text-sm font-medium text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1">
          <Plus className="w-4 h-4" />
          Add note
        </button>
      )}

      <FormFooter
        cancelHref={cancelHref}
        isSubmitting={isSubmitting}
        label={entry ? `Save changes · ${formatRs(amount)}` : `Save ${terms.entry} · ${formatRs(amount)}`}
      />
    </form>
  );
}

export function FormFooter({
  cancelHref,
  isSubmitting,
  label,
  variant = 'primary',
}: {
  cancelHref: string;
  isSubmitting: boolean;
  label: string;
  variant?: 'primary' | 'success';
}) {
  return (
    // Phones: fixed at the bottom of the screen, over the tabs. Computers: the end of the form.
    <div className="form-footer fixed inset-x-0 bottom-0 z-50 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] bg-white border-t border-zinc-200 flex gap-2 lg:static lg:z-auto lg:px-0 lg:pt-4 lg:pb-0 lg:border-zinc-100 lg:justify-end">
      <Link href={cancelHref} transitionTypes={['nav-back']} className={buttonClass('secondary', 'max-lg:h-12 lg:h-10')}>
        Cancel
      </Link>
      <button type="submit" disabled={isSubmitting} className={buttonClass(variant, 'max-lg:h-12 max-lg:flex-1 max-lg:text-base lg:h-10 px-5')}>
        {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
        {isSubmitting ? 'Saving…' : label}
      </button>
    </div>
  );
}

export function NoContactsYet({ kind }: { kind: ContactKind }) {
  const terms = SIDES[kind];
  return (
    <div className="text-center py-8">
      <p className="text-sm font-medium text-zinc-900">No {terms.many} yet</p>
      <p className="text-sm text-zinc-500 mt-1">
        Add a {terms.one} first, then record {terms.entry}s and payments.
      </p>
      <Link href={`${terms.base}/new`} className={buttonClass('primary', 'mt-4')}>
        <UserPlus className="w-4 h-4" />
        Add {terms.one}
      </Link>
    </div>
  );
}
