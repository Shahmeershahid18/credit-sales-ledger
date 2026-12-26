import React from 'react';
import { Document, Page, StyleSheet, Text, View, type Styles } from '@react-pdf/renderer';
import { formatMonth } from '@/lib/format';
import { utilizationPeriod, type PaymentUtilization, type ReceivableRow } from '@/lib/payment-utilization';

// Payment Utilization Summary, laid out like the owner's sample: the receipts and what each
// paid for, where the money went, the key figures and what customers owe. The built-in
// Helvetica only covers Latin-1, so text sticks to plain characters.

export type PaymentUtilizationPdfData = {
  ledgerName: string;
  data: PaymentUtilization;
  generatedOn: string; // "25 Dec 2026"
};

const GRID = '#bdbdbd';
const HEAD = '#d9d9d9';
const TOTAL = '#efefef';
const EARLIER = '#fdf3dc';
const GREY = '#6b7280';

const s = StyleSheet.create({
  page: { paddingTop: 28, paddingBottom: 34, paddingHorizontal: 32, fontFamily: 'Helvetica', fontSize: 8, color: '#111111' },
  title: { fontFamily: 'Helvetica-Bold', fontSize: 17, textAlign: 'center' },
  subtitle: { fontSize: 8, color: GREY, marginTop: 3, textAlign: 'center' },
  section: { fontFamily: 'Helvetica-Bold', fontSize: 11, marginTop: 12, marginBottom: 5 },
  table: { borderTopWidth: 0.6, borderLeftWidth: 0.6, borderColor: GRID },
  row: { flexDirection: 'row' },
  cell: { borderRightWidth: 0.6, borderBottomWidth: 0.6, borderColor: GRID, paddingVertical: 3, paddingHorizontal: 4 },
  right: { textAlign: 'right' },
  head: { backgroundColor: HEAD, fontFamily: 'Helvetica-Bold' },
  total: { backgroundColor: TOTAL, fontFamily: 'Helvetica-Bold' },
  earlier: { backgroundColor: EARLIER },
  note: { fontSize: 7, color: GREY, marginTop: 3 },
  footer: { position: 'absolute', bottom: 14, left: 32, right: 32, flexDirection: 'row', justifyContent: 'space-between', fontSize: 7, color: '#a1a1aa' },
});

const plain = (text: string) =>
  text
    .replace(/[\u2212\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\u2026/g, '...')
    .replace(/[^\x20-\xff]/g, '?');
const n = (v: number | undefined, zero = '-') =>
  !v || Math.abs(v) < 0.5 ? zero : v < 0 ? `(${Math.round(-v).toLocaleString('en-PK')})` : Math.round(v).toLocaleString('en-PK');
const dayMonth = (d: string) => `${d.slice(8, 10)}-${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(d.slice(5, 7)) - 1]}`;

/** A table row: cells with their widths (percent) and alignment */
function Row({ cells, style }: { cells: { text: string; width: number; right?: boolean }[]; style?: Styles[string] }) {
  return (
    <View style={[s.row, style ?? {}]} wrap={false}>
      {cells.map((c, i) => (
        <Text key={i} style={[s.cell, { width: `${c.width}%` }, c.right ? s.right : {}]}>
          {plain(c.text)}
        </Text>
      ))}
    </View>
  );
}

export function PaymentUtilizationDocument({ ledgerName, data: u, generatedOn }: PaymentUtilizationPdfData) {
  const monthName = formatMonth(u.month);

  // Table 1: date, customer, received, one column per use, total used, balance
  const fixed = 8 + 9 + 9 + 9; // date, received, total used, balance
  const useWidth = u.columns.length ? Math.min(10, (100 - fixed - 16) / u.columns.length) : 0;
  const customerWidth = 100 - fixed - useWidth * u.columns.length;
  const usesRow = (date: string, party: string, received: string, used: Record<string, number>, totalUsed: string, balance: string) => [
    { text: date, width: 8 },
    { text: party, width: customerWidth },
    { text: received, width: 9, right: true },
    ...u.columns.map((c) => ({ text: n(used[c.key]), width: useWidth, right: true })),
    { text: totalUsed, width: 9, right: true },
    { text: balance, width: 9, right: true },
  ];

  const balanceShare = u.totals.received ? Math.round((u.totals.balance / u.totals.received) * 1000) / 10 : 0;
  // Table 4: the columns that apply (returns, and the purchases side of customers you also buy from)
  const credits = u.receivableTotals.credits !== 0;
  const both = u.hasPayable;
  type Amounts = Omit<ReceivableRow, 'customerId' | 'name'>;
  const recColumns: { head: string; value: (r: Amounts) => string }[] = [
    { head: 'Before the month', value: (r) => n(r.previous) },
    { head: 'Bill amount', value: (r) => n(r.billed) },
    { head: 'Received', value: (r) => n(r.received) },
    ...(credits ? [{ head: 'Returns, settled', value: (r: Amounts) => n(r.credits) }] : []),
    { head: both ? 'Outstanding' : 'Outstanding (to receive)', value: (r) => n(r.outstanding, '0') },
    ...(both
      ? [
          { head: 'Payable to them (purchases)', value: (r: Amounts) => n(r.payable) },
          { head: 'Net (after give and take)', value: (r: Amounts) => n(r.net, '0') },
        ]
      : []),
  ];
  const nameWidth = recColumns.length > 5 ? 24 : 36;
  const recWidth = (100 - nameWidth) / recColumns.length;
  const recRow = (name: string, r: Amounts) => [
    { text: name, width: nameWidth },
    ...recColumns.map((c) => ({ text: c.value(r), width: recWidth, right: true })),
  ];

  const key: [string, number, boolean?][] = [
    ['Total Received', u.key.received],
    ['Total Utilized (vendors + salary + other expenses)', u.key.utilized],
    ['Withdrawal (personal)', u.key.withdrawn],
    ['Balance Remaining', u.key.balance, true],
    ...(u.key.fromEarlier > 0 ? ([[`Paid from money before ${monthName}`, u.key.fromEarlier]] as [string, number][]) : []),
    ['Receivable from Customers', u.key.receivable],
  ];

  return (
    <Document title={`Payment Utilization Summary - ${monthName}`} author={ledgerName} creator="Credit Ledger">
      <Page size="A4" style={s.page}>
        <Text style={s.title}>Payment Utilization Summary</Text>
        <Text style={s.subtitle}>
          {plain(ledgerName)} | Month: {utilizationPeriod(u)} | Currency: PKR | From the ledger; payments out matched to the oldest money received
        </Text>

        <Text style={s.section}>1. Customer Payments and Their Utilization</Text>
        {u.rows.length === 0 && u.earlier.total === 0 ? (
          <Text>No money was received from customers or paid out in {monthName}.</Text>
        ) : (
          <View style={s.table}>
            <Row
              style={s.head}
              cells={[
                { text: 'Date', width: 8 },
                { text: 'Customer', width: customerWidth },
                { text: 'Received', width: 9, right: true },
                ...u.columns.map((c) => ({ text: c.label, width: useWidth, right: true })),
                { text: 'Total Used', width: 9, right: true },
                { text: 'Balance', width: 9, right: true },
              ]}
            />
            {u.rows.map((r) => (
              <Row key={r.id} cells={usesRow(dayMonth(r.date), r.party, n(r.received), r.used, n(r.totalUsed), n(r.balance, '0'))} />
            ))}
            <Row style={s.total} cells={usesRow('', 'TOTAL', n(u.totals.received), u.totals.used, n(u.totals.totalUsed), n(u.totals.balance, '0'))} />
            {u.earlier.total > 0 && (
              <Row style={s.earlier} cells={usesRow('', `Also paid from money before ${monthName}`, '-', u.earlier.used, n(u.earlier.total), '-')} />
            )}
          </View>
        )}

        <Text style={s.section}>2. Where the Money Went</Text>
        <View style={[s.table, { marginHorizontal: 60 }]}>
          <Row
            style={s.head}
            cells={[
              { text: 'Expense Category', width: 60 },
              { text: 'Amount', width: 20, right: true },
              { text: '% of received', width: 20, right: true },
            ]}
          />
          {u.lines.map((l) => (
            <Row
              key={`${l.group}-${l.label}`}
              cells={[
                { text: l.label, width: 60 },
                { text: n(l.amount), width: 20, right: true },
                { text: `${l.share}%`, width: 20, right: true },
              ]}
            />
          ))}
          <Row
            style={s.total}
            cells={[
              { text: 'Balance (not yet utilized)', width: 60 },
              { text: n(u.totals.balance, '0'), width: 20, right: true },
              { text: `${balanceShare}%`, width: 20, right: true },
            ]}
          />
        </View>
        {u.earlierLines.length > 0 && (
          <Text style={[s.note, { marginHorizontal: 60 }]}>
            Also paid from money before {monthName}: {u.earlierLines.map((l) => `${plain(l.label)} ${n(l.amount)}`).join(', ')}.
          </Text>
        )}

        <Text style={s.section}>3. Key Figures</Text>
        <View style={[s.table, { marginHorizontal: 90 }]}>
          <Row
            style={s.head}
            cells={[
              { text: 'Key figure', width: 68 },
              { text: 'Amount (PKR)', width: 32, right: true },
            ]}
          />
          {key.map(([label, value, total]) => (
            <Row
              key={label}
              style={total ? s.total : undefined}
              cells={[
                { text: label, width: 68 },
                { text: n(value, '0'), width: 32, right: true },
              ]}
            />
          ))}
        </View>

        {both && (
          <Text style={[s.note, { marginHorizontal: 90 }]}>
            Receivable from Customers is after give and take with customers you also buy from (table 4), as on the dashboard.
          </Text>
        )}

        <Text style={s.section}>4. Customer Receivables</Text>
        {u.receivables.length === 0 ? (
          <Text>No customer owes anything.</Text>
        ) : (
          <View style={s.table}>
            <Row
              style={s.head}
              cells={[{ text: 'Customer', width: nameWidth }, ...recColumns.map((c) => ({ text: c.head, width: recWidth, right: true }))]}
            />
            {u.receivables.map((r) => (
              <Row key={r.customerId} cells={recRow(r.name, r)} />
            ))}
            <Row style={s.total} cells={recRow('TOTAL', u.receivableTotals)} />
          </View>
        )}
        <Text style={s.note}>
          Outstanding = before the month + bill amount - received{credits ? ' - returns and settlements' : ''}. In brackets: an advance.
          {both ? ' Net = outstanding - what you owe the same party for purchases (raw material, say); in brackets: you owe them.' : ''}
        </Text>

        <View style={s.footer} fixed>
          <Text>
            {plain(ledgerName)} - payment utilization {monthName} - generated {generatedOn}
          </Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}
