'use server';

import { revalidatePath } from 'next/cache';
import { BusinessEntrySchema, CostPriceSchema, CustomerPricesSchema, MonthSchema, OwnerFiguresSchema, StockCountSchema, firstIssue } from '@/lib/validators';
import {
  createBusinessEntry,
  deleteBusinessEntry,
  deleteOwnerFigures,
  deleteStockCount,
  getCustomerPriceList,
  saveCustomerPrices,
  saveOwnerFigures,
  saveStockCount,
  setCostPrice,
  updateBusinessEntry,
} from '@/lib/queries';
import { requireUser } from '@/lib/auth';
import { Material } from '@/lib/types';
import { toCustomerRates, type CustomerRate } from '@/lib/profit';

type Result = { success: true } | { success: false; error: string };

const failure = (err: unknown, fallback: string): Result => ({
  success: false,
  error: err instanceof Error ? err.message : fallback,
});

/** Adds an expense, owner investment or withdrawal, or corrects one (with `id`) */
export async function saveBusinessEntryAction(
  id: string | null,
  input: { kind: string; entry_date: string; amount: string | number; category?: string | null; notes?: string | null }
): Promise<Result> {
  try {
    await requireUser();
    const parsed = BusinessEntrySchema.safeParse(input);
    if (!parsed.success) return { success: false, error: firstIssue(parsed.error) };
    if (id) await updateBusinessEntry(id, parsed.data);
    else await createBusinessEntry(parsed.data);
    revalidatePath('/', 'layout');
    return { success: true };
  } catch (err) {
    return failure(err, 'Failed to save the entry');
  }
}

export async function deleteBusinessEntryAction(id: string): Promise<Result> {
  try {
    await requireUser();
    await deleteBusinessEntry(id);
    revalidatePath('/', 'layout');
    return { success: true };
  } catch (err) {
    return failure(err, 'Failed to delete the entry');
  }
}

/** Saves the stock in hand at the end of `month` (YYYY-MM), replacing an earlier count */
export async function saveStockCountAction(month: string, input: { count_date?: string | null; items: unknown; notes?: string | null }): Promise<Result | { success: true; warning: string }> {
  try {
    await requireUser();
    const m = MonthSchema.safeParse(month);
    if (!m.success) return { success: false, error: firstIssue(m.error) };
    const parsed = StockCountSchema.safeParse(input);
    if (!parsed.success) return { success: false, error: firstIssue(parsed.error) };
    const saved = await saveStockCount(m.data, parsed.data);
    revalidatePath('/', 'layout');
    if (parsed.data.count_date && !saved.count_date) {
      return {
        success: true,
        warning:
          'The stock is saved, but not the stock taking date: the database needs an update. Run supabase/migrations/20261217000000_stock_taking_date.sql in the Supabase SQL Editor, then save again.',
      };
    }
    return { success: true };
  } catch (err) {
    return failure(err, 'Failed to save the stock count');
  }
}

export async function deleteStockCountAction(month: string): Promise<Result> {
  try {
    await requireUser();
    const m = MonthSchema.safeParse(month);
    if (!m.success) return { success: false, error: firstIssue(m.error) };
    await deleteStockCount(m.data);
    revalidatePath('/', 'layout');
    return { success: true };
  } catch (err) {
    return failure(err, 'Failed to delete the stock count');
  }
}

/** Removes the cash and bank, machinery and prepaid saved for `month` (YYYY-MM) */
export async function deleteOwnerFiguresAction(month: string): Promise<Result> {
  try {
    await requireUser();
    const m = MonthSchema.safeParse(month);
    if (!m.success) return { success: false, error: firstIssue(m.error) };
    await deleteOwnerFigures(m.data);
    revalidatePath('/', 'layout');
    return { success: true };
  } catch (err) {
    return failure(err, 'Failed to remove the figures');
  }
}

/** Saves the cash and bank, machinery and prepaid at the end of `month` (YYYY-MM); all empty removes them */
export async function saveOwnerFiguresAction(
  month: string,
  input: { cash_bank: string | number; machinery: string | number; prepaid: string | number }
): Promise<Result> {
  try {
    await requireUser();
    const m = MonthSchema.safeParse(month);
    if (!m.success) return { success: false, error: firstIssue(m.error) };
    if ([input.cash_bank, input.machinery, input.prepaid].every((v) => String(v ?? '').trim() === '')) {
      await deleteOwnerFigures(m.data);
    } else {
      const parsed = OwnerFiguresSchema.safeParse({ cash_bank: input.cash_bank || 0, machinery: input.machinery || 0, prepaid: input.prepaid || 0 });
      if (!parsed.success) return { success: false, error: firstIssue(parsed.error) };
      await saveOwnerFigures(m.data, parsed.data);
    }
    revalidatePath('/', 'layout');
    return { success: true };
  } catch (err) {
    return failure(err, 'Failed to save the figures');
  }
}

/** Sets a product's cost price; an empty value clears it */
export async function saveCostPriceAction(
  materialId: string,
  value: string | number | null
): Promise<{ success: true; material: Material } | { success: false; error: string }> {
  try {
    await requireUser();
    const parsed = CostPriceSchema.safeParse(value);
    if (!parsed.success) return { success: false, error: firstIssue(parsed.error) };
    const material = await setCostPrice(materialId, parsed.data);
    revalidatePath('/', 'layout');
    return { success: true, material };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Failed to save the cost price' };
  }
}

/** Saves a customer's own sale rates and cost prices; a product with neither goes back to the general prices */
export async function saveCustomerPricesAction(customerId: string, items: unknown): Promise<Result> {
  try {
    await requireUser();
    const parsed = CustomerPricesSchema.safeParse(items);
    if (!parsed.success) return { success: false, error: firstIssue(parsed.error) };
    await saveCustomerPrices(customerId, parsed.data);
    revalidatePath('/', 'layout');
    return { success: true };
  } catch (err) {
    return failure(err, 'Failed to save the prices');
  }
}

/** A customer's rates for the sale form, by product name (lower case) */
export async function getCustomerRatesAction(
  customerId: string
): Promise<{ success: true; rates: Record<string, CustomerRate> } | { success: false; error: string }> {
  try {
    await requireUser();
    return { success: true, rates: toCustomerRates(await getCustomerPriceList(customerId)) };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Failed to load the prices' };
  }
}
