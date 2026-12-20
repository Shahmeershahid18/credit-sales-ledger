import { z } from 'zod';
import { isValidDateStr } from './format';

const dateField = z.string().refine(isValidDateStr, 'Please enter a valid date');

const optionalText = z
  .string()
  .trim()
  .nullish()
  .transform((v) => v || null);

export const CustomerSchema = z.object({
  name: z.string().trim().min(2, 'Customer name must be at least 2 characters'),
  phone: optionalText,
  address: optionalText,
});

export const CreditSaleSchema = z.object({
  customer_id: z.string().min(1, 'Please select a customer'),
  sale_date: dateField,
  material: z.string().trim().min(1, 'Material name is required'),
  quantity: z.coerce.number().positive('Quantity must be greater than 0'),
  unit: z.string().trim().min(1).default('bag'),
  rate: z.coerce.number().positive('Rate must be greater than 0'),
  credit_days: z.coerce.number().int('Credit days must be a whole number').min(0, 'Credit days must be 0 or more'),
  notes: optionalText,
  cost_rate: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : v),
    z.coerce.number().min(0, 'The cost price cannot be negative').nullable()
  ),
});

export const PaymentSchema = z.object({
  customer_id: z.string().min(1, 'Please select a customer'),
  payment_date: dateField,
  amount: z.coerce.number().positive('Payment amount must be greater than 0'),
  method: z.enum(['cash', 'bank', 'cheque']).default('cash'),
  sale_id: optionalText,
  notes: optionalText,
});

const optionalNumber = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess((v) => (v === '' || v === null || v === undefined ? null : v), schema.nullable());

/**
 * A customer return or vendor return: the reason is required. With a quantity and rate
 * (and the product), the amount is quantity x rate.
 */
export const ReturnSchema = z
  .object({
    customer_id: z.string().min(1, 'Please select the party'),
    return_date: dateField,
    // With quantity and rate the amount is worked out from them, so it may be left empty
    amount: optionalNumber(z.coerce.number().positive('The return amount must be greater than 0')),
    sale_id: optionalText,
    reason: z.string().trim().min(2, 'Please enter the reason for the return').max(200, 'The reason is too long'),
    material: z.string().trim().max(80, 'The product name is too long').nullish().transform((v) => v || null),
    quantity: optionalNumber(z.coerce.number().positive('The quantity must be greater than 0')),
    unit: z.string().trim().max(20).nullish().transform((v) => v || null),
    rate: optionalNumber(z.coerce.number().min(0, 'The rate cannot be negative')),
    // Customer returns: what one unit of the goods cost you, kept only with a quantity
    cost_rate: optionalNumber(z.coerce.number().min(0, 'The cost price cannot be negative')),
  })
  .refine((r) => (r.quantity === null) === (r.rate === null), { message: 'Enter both the quantity and the rate, or neither', path: ['quantity'] })
  .refine((r) => r.quantity === null || r.material, { message: 'Please enter the product returned', path: ['material'] })
  .transform((r) =>
    r.quantity !== null && r.rate !== null
      ? { ...r, amount: Math.round(r.quantity * r.rate * 100) / 100, unit: r.unit ?? 'kg' }
      : { ...r, cost_rate: null }
  )
  .refine((r) => r.amount !== null && r.amount > 0, { message: 'The return amount must be greater than 0', path: ['amount'] })
  .transform((r) => ({ ...r, amount: r.amount as number }));

function optionalRate(message: string) {
  return z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : v),
    z.coerce.number().min(0, message).nullable()
  );
}

export const ContactKindSchema = z.enum(['customer', 'vendor']);

export const PartyRolesSchema = z
  .object({ is_customer: z.boolean(), is_vendor: z.boolean() })
  .refine((r) => r.is_customer || r.is_vendor, 'Choose customer, vendor or both.');

/** A party's opening balance; an amount of 0 means none */
export const OpeningBalanceSchema = z
  .object({
    amount: z.coerce.number().min(0, 'The opening balance cannot be negative'),
    direction: z.enum(['receivable', 'payable']),
    date: dateField,
    due_date: z.preprocess((v) => (v === '' || v === null || v === undefined ? null : v), dateField.nullable()),
  })
  .refine((o) => !o.due_date || o.due_date >= o.date, {
    message: 'The due date cannot be before the opening balance date',
    path: ['due_date'],
  });

export const SettlementSchema = z.object({
  amount: z.coerce.number().positive('The adjustment amount must be greater than 0'),
  date: dateField,
  notes: optionalText,
});

/** A statement period: both dates valid, from on or before to */
export const StatementRangeSchema = z
  .object({ from: dateField, to: dateField })
  .refine((r) => r.from <= r.to, 'The start date must be on or before the end date');

export const MaterialSchema = z.object({
  name: z.string().trim().min(1, 'Material name is required').max(80, 'Material name is too long'),
  unit: z.string().trim().min(1, 'Unit is required').max(20),
  rate: optionalRate('Sale rate cannot be negative'),
  purchase_rate: optionalRate('Purchase rate cannot be negative'),
});

/** An expense, owner investment, owner withdrawal, asset or advance */
export const BusinessEntrySchema = z
  .object({
    kind: z.enum(['expense', 'investment', 'withdrawal', 'asset', 'advance']),
    entry_date: dateField,
    amount: z.coerce.number().positive('The amount must be greater than 0'),
    category: z.string().trim().max(60, 'The category is too long').nullish().transform((v) => v || null),
    months: z.coerce.number().nullish(),
    notes: z.string().trim().max(200, 'The note is too long').nullish().transform((v) => v || null),
  })
  .refine((e) => e.kind !== 'expense' || e.category, { message: 'Please choose or type the expense category', path: ['category'] })
  .refine((e) => e.kind !== 'asset' || e.category, { message: 'Please type what the asset is, e.g. Machinery', path: ['category'] })
  .refine((e) => e.kind !== 'advance' || e.category, { message: 'Please type what the advance is for, e.g. Rent', path: ['category'] })
  .refine((e) => e.kind !== 'advance' || (Number.isInteger(e.months) && e.months! >= 1 && e.months! <= 120), {
    message: 'Please enter how many months the advance covers (1 to 120)',
    path: ['months'],
  })
  .transform((e) => ({
    ...e,
    category: e.kind === 'investment' || e.kind === 'withdrawal' ? null : e.category,
    months: e.kind === 'advance' ? e.months! : null,
  }));

/** The cash in hand and bank balance at the end of a month */
export const CashBalanceSchema = z.object({
  cash: z.coerce.number().min(0, 'Cash in hand cannot be below 0').max(1e12, 'The cash amount is too large'),
  bank: z.coerce.number().min(-1e12, 'The bank amount is too large').max(1e12, 'The bank amount is too large'),
  notes: z.string().trim().max(200, 'The note is too long').nullish().transform((v) => v || null),
});

export const MonthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Please choose a valid month');

/** The stock in hand at the end of a month, line by line */
export const StockCountSchema = z.object({
  count_date: z
    .string()
    .nullish()
    .transform((v) => v || null)
    .refine((v) => v === null || isValidDateStr(v), 'Please enter a valid stock taking date'),
  items: z
    .array(
      z.object({
        kind: z.enum(['raw', 'wip', 'finished', 'packing', 'rejected']),
        name: z.string().trim().min(1, 'Every stock line needs an item name').max(80, 'An item name is too long'),
        quantity: z.coerce.number().min(0, 'Quantity cannot be negative'),
        unit: z.string().trim().max(20).default(''),
        rate: z.coerce.number().min(0, 'Rate cannot be negative'),
      })
    )
    .max(300, 'Too many stock lines'),
  notes: z.string().trim().max(200, 'The note is too long').nullish().transform((v) => v || null),
});

export const CostPriceSchema = optionalRate('The cost price cannot be negative');

/**
 * First validation message, for showing in a form
 */
export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? 'Invalid input';
}

export type CustomerFormData = z.infer<typeof CustomerSchema>;
export type CreditSaleFormData = z.infer<typeof CreditSaleSchema>;
export type PaymentFormData = z.infer<typeof PaymentSchema>;
export type MaterialFormData = z.infer<typeof MaterialSchema>;

const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be 72 characters or fewer');

export const NewUserSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email('Please enter a valid email address')),
  full_name: z.string().trim().max(80, 'Name is too long'),
  password,
  role: z.enum(['admin', 'user']),
});

export const UpdateUserSchema = NewUserSchema.pick({ full_name: true, role: true });

export const PasswordSchema = password;

export const ChangePasswordSchema = z
  .object({
    current: z.string().min(1, 'Please enter your current password'),
    password,
    confirm: z.string(),
  })
  .refine((d) => d.password === d.confirm, { message: 'The new passwords do not match', path: ['confirm'] });

/** A customer's own prices: each product with an optional sale rate and cost price */
export const CustomerPricesSchema = z
  .array(
    z.object({
      material: z.string().trim().min(1, 'Every price needs a product').max(80, 'A product name is too long'),
      unit: z.string().trim().min(1).max(20).default('bag'),
      sale_rate: optionalRate('The sale rate cannot be negative'),
      cost_price: optionalRate('The cost price cannot be negative'),
    })
  )
  .max(500, 'Too many prices');

// Push services of Chrome and Android, Safari, Firefox, and Edge on Windows. The server posts
// to this address, so it must be one of theirs.
const PUSH_HOSTS = /^(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)+notify\.windows\.com)$/;

function isPushEndpoint(value: string): boolean {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return url.protocol === 'https:' && url.port === '' && PUSH_HOSTS.test(url.hostname);
}

/** A browser's notification subscription, as PushSubscription.toJSON() gives it */
export const PushSubscriptionSchema = z.object({
  endpoint: z.string().max(2000).refine(isPushEndpoint, 'Notifications from this browser are not supported.'),
  keys: z.object({
    p256dh: z.string().regex(/^[\w-]{80,100}=*$/, 'The browser sent an invalid notification key.'),
    auth: z.string().regex(/^[\w-]{16,32}=*$/, 'The browser sent an invalid notification key.'),
  }),
});
