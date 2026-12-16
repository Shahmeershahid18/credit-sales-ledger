import React from 'react';
import { Document, Page, StyleSheet, Text, View } from '@react-pdf/renderer';
import type { StockCount } from '@/lib/types';
import { formatDate, formatMonth, formatQuantity } from '@/lib/format';
import { sheetLines } from '@/lib/stock';

// The Stock Taking & Evaluation sheet: one table with every stock line, category by
// category, and the total stock value. The built-in Helvetica only covers Latin-1, so
// text sticks to plain characters.

export type StockSheetPdfData = {
  ledgerName: string;
  count: StockCount;
  generatedOn: string; // "17 Dec 2026"
};

const NAVY = '#1f3a5f';
const GRID = '#9fb0c3';
const ZEBRA = '#edf1f6';
const TOTAL = '#dde5ee';
const GREEN = '#0b6b2b';
const GREY = '#7a7a7a';

const s = StyleSheet.create({
  page: { paddingTop: 34, paddingBottom: 48, paddingHorizontal: 42, fontFamily: 'Helvetica', fontSize: 9.5, color: '#111111' },
  title: { fontFamily: 'Helvetica-Bold', fontSize: 18, color: NAVY, textAlign: 'center' },
  date: { fontFamily: 'Helvetica-Bold', fontSize: 11, marginTop: 16, marginBottom: 12, marginLeft: 6 },
  table: { borderLeftWidth: 0.75, borderColor: GRID },
  row: { flexDirection: 'row' },
  cell: { borderRightWidth: 0.75, borderBottomWidth: 0.75, borderColor: GRID, paddingHorizontal: 6 },
  head: { backgroundColor: NAVY, color: '#ffffff', fontFamily: 'Helvetica-Bold', textAlign: 'center', paddingVertical: 8 },
  total: { backgroundColor: TOTAL, fontFamily: 'Helvetica-Bold', paddingVertical: 9 },
  box: { marginTop: 10, marginLeft: 6, width: 270, borderWidth: 0.75, borderColor: '#bfbfbf', paddingVertical: 7, paddingHorizontal: 10 },
  boxTitle: { fontFamily: 'Helvetica-Bold', fontSize: 12 },
  boxValue: { fontFamily: 'Helvetica-Bold', fontSize: 20, color: GREEN, marginTop: 7, marginBottom: 8 },
  boxNote: { fontSize: 9, color: GREY },
  footer: { position: 'absolute', bottom: 22, left: 42, right: 42, flexDirection: 'row', justifyContent: 'space-between', fontSize: 7.5, color: '#a1a1aa' },
});

type Align = 'left' | 'center' | 'right';
const COLS: { label: string; flex: number; align: Align }[] = [
  { label: 'Sr. No.', flex: 70, align: 'center' },
  { label: 'Category', flex: 190, align: 'left' },
  { label: 'Item Description', flex: 260, align: 'left' },
  { label: 'Unit', flex: 79, align: 'center' },
  { label: 'Physical Stock', flex: 150, align: 'right' },
  { label: 'Rate (Rs.)', flex: 150, align: 'right' },
  { label: 'Total Cost (Rs.)', flex: 240, align: 'right' },
];
const flexOf = (from: number, to: number) => COLS.slice(from, to).reduce((sum, c) => sum + c.flex, 0);
// Percentages (cell padding included), so the merged total cells line up with the columns above them
const width = (flex: number) => ({ width: `${(flex / flexOf(0, COLS.length)) * 100}%` });

const num = (v: number) => (Math.round(v * 100) / 100).toLocaleString('en-PK', { maximumFractionDigits: 2 });
/** "kg" and "Kg" are typed both ways: the sheet shows one */
const unitLabel = (unit: string) => unit.charAt(0).toUpperCase() + unit.slice(1).toLowerCase();

export function StockSheetDocument({ ledgerName, count, generatedOn }: StockSheetPdfData) {
  const monthName = formatMonth(count.month);
  const lines = sheetLines(count.items);
  // Roomy rows like the paper sheet; tighter ones when there are many lines
  const paddingVertical = lines.length > 12 ? 5 : 8;

  return (
    <Document title={`Stock Taking & Evaluation - ${monthName}`} author={ledgerName} creator="Credit Ledger">
      <Page size="A4" orientation="landscape" style={s.page}>
        <Text style={s.title}>Stock Taking & Evaluation for the month of {monthName}</Text>
        <Text style={s.date}>Stock Taking Date: {count.count_date ? formatDate(count.count_date) : '____________________'}</Text>

        <View style={s.table}>
          <View style={s.row} fixed>
            {COLS.map((c) => (
              <Text key={c.label} style={[s.cell, s.head, width(c.flex)]}>
                {c.label}
              </Text>
            ))}
          </View>
          {lines.map((l, i) => {
            const values = [String(i + 1), l.label, l.name, unitLabel(l.unit), formatQuantity(l.quantity), num(l.rate), num(l.amount)];
            return (
              <View key={i} style={[s.row, i % 2 ? { backgroundColor: ZEBRA } : {}]} wrap={false}>
                {COLS.map((c, j) => (
                  <Text key={c.label} style={[s.cell, width(c.flex), { textAlign: c.align, paddingVertical }]}>
                    {values[j]}
                  </Text>
                ))}
              </View>
            );
          })}
        </View>

        {/* Kept together, so the total is never alone on a page without its value box */}
        <View wrap={false}>
          <View style={[s.table, s.row]}>
            <Text style={[s.cell, s.total, width(flexOf(0, 5))]}> </Text>
            <Text style={[s.cell, s.total, width(COLS[5].flex), { textAlign: 'right' }]}>Total:</Text>
            <Text style={[s.cell, s.total, width(COLS[6].flex), { textAlign: 'right' }]}>{num(count.total)}</Text>
          </View>
          <View style={s.box}>
            <Text style={s.boxTitle}>Total Stock Value</Text>
            <Text style={s.boxValue}>Rs. {num(count.total)}</Text>
            <Text style={s.boxNote}>Grand Total of all Stock Values</Text>
          </View>
        </View>

        <View style={s.footer} fixed>
          <Text>
            {ledgerName} - stock taking {monthName} - generated {generatedOn}
          </Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}
