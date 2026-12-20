import React from 'react';
import { Document, Page, StyleSheet, Text, View, type Styles } from '@react-pdf/renderer';
import { formatMonth } from '@/lib/format';
import { balanceSheetSections, type BalanceSheet, type SheetLine } from '@/lib/balance-sheet';

// Assets, Liabilities & Capital Position: the balance sheet as a two-column statement,
// section by section, like the page. The built-in Helvetica only covers Latin-1, so text
// sticks to plain characters.

export type BalanceSheetPdfData = {
  ledgerName: string;
  sheet: BalanceSheet;
  generatedOn: string; // "20 Dec 2026"
};

const INK = '#1f2937';
const GRID = '#b6c2d1';
const HEAD = '#dde6f0';
const TOTAL = '#f1f3f5';
const HIGHLIGHT = '#fff2cc';
const GRAND = '#e3f4ea';
const GREY = '#6b7280';

const s = StyleSheet.create({
  page: { paddingTop: 34, paddingBottom: 46, paddingHorizontal: 46, fontFamily: 'Helvetica', fontSize: 9.5, color: '#111111' },
  title: { fontFamily: 'Helvetica-Bold', fontSize: 18, color: INK },
  subtitle: { fontSize: 9, color: GREY, marginTop: 4 },
  section: { fontFamily: 'Helvetica-Bold', fontSize: 12, color: INK, marginTop: 13, marginBottom: 5 },
  table: { borderTopWidth: 0.75, borderLeftWidth: 0.75, borderColor: GRID },
  row: { flexDirection: 'row' },
  cell: { borderRightWidth: 0.75, borderBottomWidth: 0.75, borderColor: GRID, paddingVertical: 4, paddingHorizontal: 7 },
  label: { width: '70%' },
  amount: { width: '30%', textAlign: 'right' },
  head: { backgroundColor: HEAD, fontFamily: 'Helvetica-Bold' },
  note: { fontSize: 7.5, color: GREY, marginTop: 1.5 },
  footnote: { fontSize: 8, color: GREY, marginTop: 6, lineHeight: 1.35 },
  footer: { position: 'absolute', bottom: 20, left: 46, right: 46, flexDirection: 'row', justifyContent: 'space-between', fontSize: 7.5, color: '#a1a1aa' },
});

const LINE_STYLE: Record<NonNullable<SheetLine['style']>, Styles[string]> = {
  total: { backgroundColor: TOTAL, fontFamily: 'Helvetica-Bold' },
  highlight: { backgroundColor: HIGHLIGHT },
  grand: { backgroundColor: GRAND, fontFamily: 'Helvetica-Bold' },
};

const plain = (text: string) => text.replace(/\u2212/g, '-').replace(/[\u2018\u2019]/g, "'");
const num = (v: number) => {
  const text = Math.abs(Math.round(v)).toLocaleString('en-PK');
  return v < -0.5 ? `-${text}` : text;
};

export function BalanceSheetDocument({ ledgerName, sheet, generatedOn }: BalanceSheetPdfData) {
  const { period, end } = sheet;
  const monthName = formatMonth(period.month);
  const sections = balanceSheetSections(sheet);
  // Assets and liabilities are one table, as on paper
  const tables = [
    { title: '1. Assets and Liabilities', lines: [...sections[0].lines, { label: 'Less: liabilities', amount: 0, style: undefined, heading: true }, ...sections[1].lines] },
    { title: '2. Capital Position', lines: sections[2].lines },
    { title: `3. ${sections[3].title}`, lines: sections[3].lines },
  ];

  return (
    <Document title={`Assets, Liabilities & Capital Position - ${monthName}`} author={ledgerName} creator="Credit Ledger">
      <Page size="A4" style={s.page}>
        <Text style={s.title}>Assets, Liabilities & Capital Position</Text>
        <Text style={s.subtitle}>
          {ledgerName} | {period.yearly ? `Year ${period.year}, ` : ''}as at the end of {monthName} | All amounts in Pakistani Rupees (Rs.)
        </Text>

        {tables.map((t) => (
          <View key={t.title} wrap={false}>
            <Text style={s.section}>{t.title}</Text>
            <View style={s.table}>
              <View style={[s.row, s.head]}>
                <Text style={[s.cell, s.label]}>Particulars</Text>
                <Text style={[s.cell, s.amount]}>Amount (Rs.)</Text>
              </View>
              {t.lines.map((l, i) =>
                'heading' in l ? (
                  <View key={i} style={s.row}>
                    <Text style={[s.cell, { width: '100%', fontFamily: 'Helvetica-Bold', color: GREY }]}>{l.label}</Text>
                  </View>
                ) : (
                  <View key={i} style={[s.row, l.style ? LINE_STYLE[l.style] : {}]}>
                    <View style={[s.cell, s.label]}>
                      <Text>{plain(l.label)}</Text>
                      {l.note && <Text style={s.note}>{l.note}</Text>}
                    </View>
                    <Text style={[s.cell, s.amount]}>{l.bracket ? `(${num(l.amount)})` : num(l.amount)}</Text>
                  </View>
                )
              )}
            </View>
          </View>
        ))}

        <Text style={s.footnote}>
          Cash and bank are as entered for the month, stock is from the month&apos;s stock count, and customer and vendor balances are as at{' '}
          {monthName}&apos;s last day. Profit on balance sheet basis counts everything the business owns and is owed beyond the owner&apos;s capital,
          including opening balances from before the ledger was started.
          {end.cash?.month !== end.month || end.stock?.month !== end.month ? ' Lines marked "From" or "Not entered" are not from this month.' : ''}
        </Text>

        <View style={s.footer} fixed>
          <Text>
            {ledgerName} - balance sheet {monthName} - generated {generatedOn}
          </Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}
