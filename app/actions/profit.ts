'use server';

import { revalidatePath } from 'next/cache';
import { BusinessEntrySchema, CashBalanceSchema, CostPriceSchema, CustomerPricesSchema, MonthSchema, StockCountSchema, firstIssue } from '@/lib/validators';
import {
  createBusinessEntry,
  deleteBusinessEntry,
  deleteCashBalance,
  saveCashBalance,
  deleteStockCount,
  getCustomerPriceList,
  saveCustomerPrices,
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

/** Adds an expense, owner investment or withdrawal, asset or advance, or corrects one (with `id`) */
export async function saveBusinessEntryAction(
  id: string | null,
  input: { kind: string; entry_date: string; amount: string | number; category?: string | null; months?: number | null; notes?: string | null }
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

/** Saves the cash in hand and bank balance at the end of `month` (YYYY-MM); both empty removes it */
export async function saveCashBalanceAction(
  month: string,
  input: { cash: string | number; bank: string | number; notes?: string | null }
): Promise<Result> {
  try {
    await requireUser();
    const m = MonthSchema.safeParse(month);
    if (!m.success) return { success: false, error: firstIssue(m.error) };
    if (String(input.cash).trim() === '' && String(input.bank).trim() === '') {
      await deleteCashBalance(m.data);
    } else {
      const parsed = CashBalanceSchema.safeParse({ ...input, cash: input.cash || 0, bank: input.bank || 0 });
      if (!parsed.success) return { success: false, error: firstIssue(parsed.error) };
      await saveCashBalance(m.data, parsed.data);
    }
    revalidatePath('/', 'layout');
    return { success: true };
  } catch (err) {
    return failure(err, 'Failed to save the cash and bank balance');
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
