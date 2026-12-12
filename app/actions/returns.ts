'use server';

import { revalidatePath } from 'next/cache';
import { ContactKindSchema, ReturnSchema, firstIssue } from '@/lib/validators';
import { createReturn, getReturnCostSuggestion, updateReturn, type ReturnCostSuggestion } from '@/lib/queries';
import { requireUser } from '@/lib/auth';

function parseReturn(formData: FormData) {
  const kind = ContactKindSchema.safeParse(formData.get('kind') ?? 'customer');
  if (!kind.success) return { error: 'Invalid contact type' } as const;
  const parsed = ReturnSchema.safeParse({
    customer_id: formData.get('customer_id') ?? '',
    return_date: formData.get('return_date') ?? '',
    amount: formData.get('amount'),
    sale_id: formData.get('sale_id'),
    reason: formData.get('reason') ?? '',
    material: formData.get('material'),
    quantity: formData.get('quantity'),
    unit: formData.get('unit'),
    rate: formData.get('rate'),
    cost_rate: formData.get('cost_rate'),
  });
  if (!parsed.success) return { error: firstIssue(parsed.error) } as const;
  return { kind: kind.data, data: parsed.data } as const;
}

/**
 * Records a customer return (kind "customer") or a vendor return (kind "vendor")
 */
export async function addReturnAction(formData: FormData) {
  try {
    await requireUser();
    const input = parseReturn(formData);
    if ('error' in input) return { success: false, error: input.error };

    const entry = await createReturn(input.kind, input.data);

    revalidatePath('/', 'layout');
    return { success: true, entry };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Failed to save the return' };
  }
}

/**
 * Corrects a return
 */
export async function updateReturnAction(id: string, formData: FormData) {
  try {
    await requireUser();
    const input = parseReturn(formData);
    if ('error' in input) return { success: false, error: input.error };

    const entry = await updateReturn(input.kind, id, input.data);

    revalidatePath('/', 'layout');
    return { success: true, entry };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Failed to save the return' };
  }
}

/**
 * The cost of one unit of goods a customer returns, for the return form to fill in: the
 * linked sale's cost, else the product's cost on the return date
 */
export async function getReturnCostAction(input: {
  customerId: string;
  material: string;
  unit: string;
  date: string;
  saleId?: string | null;
}): Promise<{ success: true; cost: ReturnCostSuggestion | null } | { success: false; error: string }> {
  try {
    await requireUser();
    const material = String(input.material ?? '').trim();
    if (!input.customerId || !material || !/^\d{4}-\d{2}-\d{2}$/.test(String(input.date))) return { success: true, cost: null };
    const cost = await getReturnCostSuggestion({ ...input, material, unit: String(input.unit ?? '').trim() || 'kg' });
    return { success: true, cost };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Failed to look up the cost' };
  }
}
