import React from 'react';
import { Document, Page, StyleSheet, Text, View } from '@react-pdf/renderer';
import type { ProfitSummary, QuantityTotal } from '@/lib/types';
import { formatDate, formatMonth, formatQuantity } from '@/lib/format';

// Month-wise profit summary: one table per customer (sale by sale), the customer returns,
// and an overall summary down to net profit. The built-in Helvetica only covers Latin-1,
// so text sticks to plain characters ("-" for a missing value, no dashes or arrows).

export type ProfitSummaryPdfData = {
  ledgerName: string;
  summary: ProfitSummary;
  generatedOn: string; // "11 Dec 2026"
};

const INK = '#18181b';
const INK_2 = '#52525b';
const MUTED = '#a1a1aa';
const GRID = '#9ca3af';
const HEAD = '#dbe4f3';
const TOTAL = '#f1f1f2';
const LOSS = '#be123c';

const s = StyleSheet.create({
  page: { paddingTop: 40, paddingBottom: 56, paddingHorizontal: 40, fontFamily: 'Helvetica', fontSize: 8.5, color: INK },
  title: { fontFamily: 'Helvetica-Bold', fontSize: 16, textAlign: 'center' },
  subtitle: { fontFamily: 'Helvetica-Bold', fontSize: 13, textAlign: 'center', marginTop: 5 },
  ledger: { fontSize: 8, color: INK_2, textAlign: 'center', marginTop: 5 },
  section: { fontFamily: 'Helvetica-Bold', fontSize: 11, marginTop: 18, marginBottom: 6 },
  table: { borderTopWidth: 0.75, borderLeftWidth: 0.75, borderColor: GRID },
  row: { flexDirection: 'row' },
  cell: { borderRightWidth: 0.75, borderBottomWidth: 0.75, borderColor: GRID, paddingVertical: 4.5, paddingHorizontal: 5 },
  head: { backgroundColor: HEAD, fontFamily: 'Helvetica-Bold' },
  total: { backgroundColor: TOTAL, fontFamily: 'Helvetica-Bold' },
  right: { textAlign: 'right' },
  bold: { fontFamily: 'Helvetica-Bold' },
  note: { marginTop: 8, fontSize: 8, color: INK_2, lineHeight: 1.4 },
  formula: { marginTop: 8, fontSize: 9 },
  footer: { position: 'absolute', bottom: 24, left: 40, right: 40, flexDirection: 'row', justifyContent: 'space-between', fontSize: 7.5, color: MUTED },
});

/** Rupees without "Rs." (the column says Rs): 10,400 or 805.5; "-" when unknown */
const num = (v: number | null | undefined) =>
  v === null || v === undefined ? '-' : (Math.round(v * 100) / 100).toLocaleString('en-PK', { maximumFractionDigits: 2 });
const qty = (v: number | null, unit?: string | null) => (v === null ? '-' : `${formatQuantity(v)}${unit ? ` ${unit}` : ''}`);
const qtyTotal = (t: QuantityTotal, empty = '0') => (t.length ? t.map((q) => qty(q.value, q.unit)).join(' + ') : empty);

type Col = { label: string; flex: number; right?: boolean };
type Style = Extract<NonNullable<React.ComponentProps<typeof Text>['style']>, { fontSize?: unknown }>;

/** A bordered table: header, rows and an optional bold total row */
function Grid({ cols, rows, totals, width }: { cols: Col[]; rows: string[][]; totals?: string[]; width?: string }) {
  const cells = (values: string[], extra?: Style) =>
    cols.map((c, i) => (
      <Text key={i} style={[s.cell, { flex: c.flex }, c.right ? s.right : {}, extra ?? {}]}>
        {values[i] ?? ''}
      </Text>
    ));
  return (
    <View style={[s.table, width ? { width, alignSelf: 'center' } : {}]}>
      <View style={s.row} wrap={false}>
        {cells(
          cols.map((c) => c.label),
          s.head
        )}
      </View>
      {rows.map((r, i) => (
        <View key={i} style={s.row} wrap={false}>
          {cells(r)}
        </View>
      ))}
      {totals && (
        <View style={s.row} wrap={false}>
          {cells(totals, s.total)}
        </View>
      )}
    </View>
  );
}

const SALE_COLS: Col[] = [
  { label: 'Product', flex: 1.4 },
  { label: 'Sale Date', flex: 1.1 },
  { label: 'Qty', flex: 1.3, right: true },
  { label: 'Rate (Rs)', flex: 0.95, right: true },
  { label: 'Cost (Rs)', flex: 0.95, right: true },
  { label: 'Margin (Rs)', flex: 0.95, right: true },
  { label: 'Profit (Rs)', flex: 1.1, right: true },
];

const RETURN_COLS: Col[] = [
  { label: 'Customer', flex: 1.2 },
  { label: 'Product', flex: 1.35 },
  { label: 'Return Date', flex: 1.05, right: true },
  { label: 'Qty', flex: 0.85, right: true },
  { label: 'Rate (Rs)', flex: 0.75, right: true },
  { label: 'Cost (Rs)', flex: 0.75, right: true },
  { label: 'Amount (Rs)', flex: 0.95, right: true },
  { label: 'Profit Reversed (Rs)', flex: 1.15, right: true },
];

/** A cost not saved with the sale (or return) itself is marked: it was carried from another sale or a cost price */
const costCell = (cost: number | null, saved: boolean) => (cost === null ? '-' : `${num(cost)}${saved ? '' : '*'}`);

const SUMMARY_COLS: Col[] = [
  { label: 'Particulars', flex: 2.4 },
  { label: 'Qty', flex: 1.1 },
  { label: 'Amount (Rs)', flex: 1.3, right: true },
];

export function ProfitSummaryDocument({ ledgerName, summary: m, generatedOn }: ProfitSummaryPdfData) {
  const monthName = formatMonth(m.month);
  const loss = m.netProfit < 0;
  const carried =
    m.customers.some((c) => c.lines.some((l) => l.cost !== null && l.costSource !== 'saved')) ||
    m.returns.some((r) => r.cost !== null && !r.costSaved);

  return (
    <Document title={`Month Wise Profit Summary - ${monthName}`} author={ledgerName} creator="Credit Ledger">
      <Page size="A4" style={s.page}>
        <Text style={s.title}>Month Wise Profit Summary</Text>
        <Text style={s.subtitle}>For the month of {monthName}</Text>
        <Text style={s.ledger}>{ledgerName}</Text>

        {m.customers.length === 0 && <Text style={[s.note, { textAlign: 'center', marginTop: 24 }]}>No sales in {monthName}.</Text>}

        {m.customers.map((c) => (
          <View key={c.id}>
            <Text style={s.section} minPresenceAhead={60}>
              {c.name}
            </Text>
            <Grid
              cols={SALE_COLS}
              rows={c.lines.map((l) => [
                l.product,
                formatDate(l.date),
                qty(l.quantity, l.unit),
                num(l.rate),
                costCell(l.cost, l.costSource === 'saved'),
                num(l.margin),
                num(l.profit),
              ])}
              totals={['Total', '', qtyTotal(c.quantity, '-'), '', '', '', num(c.profit)]}
            />
          </View>
        ))}

        <Text style={s.section} minPresenceAhead={50}>
          Customer Return
        </Text>
        <Grid
          cols={RETURN_COLS}
          width="100%"
          rows={
            m.returns.length
              ? m.returns.map((r) => [r.customer, r.product ?? '-', formatDate(r.date), qty(r.quantity, r.unit), num(r.rate), costCell(r.cost, r.costSaved), num(r.amount), num(r.profitReversed)])
              : [['-', '-', '-', '-', '-', '-', '-', '-']]
          }
          totals={['Total', '', '', qtyTotal(m.returnQuantity), '', '', num(m.returns.reduce((t, r) => t + r.amount, 0)), num(m.returnsReversed)]}
        />

        <View wrap={false}>
          <Text style={s.section}>Overall Summary</Text>
          <Grid
            cols={SUMMARY_COLS}
            width="84%"
            rows={[
              ...m.customers.map((c) => [c.name, qtyTotal(c.quantity, '-'), num(c.profit)]),
              ['Total Sale Qty / Gross Profit', qtyTotal(m.quantity), num(m.grossProfit)],
              ['Less: Customer Return', qtyTotal(m.returnQuantity), num(m.returnsReversed)],
              ['Less: Expenses', '', num(m.expenses)],
            ]}
            totals={[loss ? 'Net Loss' : 'Net Profit', '', num(m.netProfit)]}
          />
          <Text style={[s.formula, loss ? { color: LOSS } : {}]}>Net Profit = Gross Profit - Customer Return - Expenses</Text>
        </View>

        <Text style={s.note}>
          Cost is the cost saved with each sale.
          {carried
            ? ' * Not saved with that sale or return: the linked sale\'s cost, or the cost of the same product on the nearest earlier date (from another sale), or its cost price.'
            : ''}{' '}
          Margin = rate - cost per unit; profit = margin x quantity. Profit reversed = amount - cost of the goods returned (the cost saved with the return, else as for a sale).
          {m.uncosted.count > 0
            ? ` ${m.uncosted.count} ${m.uncosted.count === 1 ? 'sale' : 'sales'} (Rs ${num(m.uncosted.amount)}) had no cost and ${
                m.uncosted.count === 1 ? 'is' : 'are'
              } not counted in profit.`
            : ''}{' '}
          The Profit and loss page can also use month-end stock counts, so its figure may differ.
        </Text>

        <View style={s.footer} fixed>
          <Text>
            {ledgerName} - profit summary {monthName} - generated {generatedOn}
          </Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}
