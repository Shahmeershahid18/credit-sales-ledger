import React from 'react';
import { Document, Page, StyleSheet, Text, View, type Styles } from '@react-pdf/renderer';
import {
  reportNextSteps,
  reportObservations,
  reportTables,
  reportTitle,
  type FinancialReport,
  type ReportLine,
  type ReportPoint,
} from '@/lib/financial-position';

// The one-page Business Financial Position Report: three two-column tables, then the
// observations and next steps, as on the page. The built-in Helvetica only covers Latin-1,
// so text sticks to plain characters.

export type FinancialPositionPdfData = {
  ledgerName: string;
  report: FinancialReport;
  generatedOn: string; // "21 Dec 2026"
};

const NAVY = '#1f3a5f';
const GRID = '#c9d3df';
const TOTAL = '#e3eaf3';
const LOSS_BG = '#fbe4e4';
const LOSS = '#b91c1c';
const GAIN_BG = '#e3f4ea';
const GAIN = '#166534';
const GREY = '#6b7280';

const s = StyleSheet.create({
  page: { paddingTop: 24, paddingBottom: 32, paddingHorizontal: 42, fontFamily: 'Helvetica', fontSize: 8.6, color: '#111111' },
  title: { fontFamily: 'Helvetica-Bold', fontSize: 16, color: NAVY, textAlign: 'center' },
  subtitle: { fontSize: 8, color: GREY, marginTop: 3, textAlign: 'center' },
  section: { fontFamily: 'Helvetica-Bold', fontSize: 10.5, color: NAVY, marginTop: 7, marginBottom: 3 },
  table: { borderTopWidth: 0.6, borderLeftWidth: 0.6, borderColor: GRID },
  row: { flexDirection: 'row' },
  cell: { borderRightWidth: 0.6, borderBottomWidth: 0.6, borderColor: GRID, paddingVertical: 2.3, paddingHorizontal: 6 },
  label: { width: '74%' },
  amount: { width: '26%', textAlign: 'right' },
  head: { backgroundColor: NAVY, color: '#ffffff', fontFamily: 'Helvetica-Bold' },
  note: { fontSize: 7, color: GREY, fontFamily: 'Helvetica' },
  warn: { color: '#b45309' },
  bullet: { flexDirection: 'row', marginBottom: 2 },
  dot: { width: 10, fontFamily: 'Helvetica-Bold' },
  bulletText: { flex: 1 },
  bold: { fontFamily: 'Helvetica-Bold' },
  footer: { position: 'absolute', bottom: 13, left: 42, right: 42, flexDirection: 'row', justifyContent: 'space-between', fontSize: 7, color: '#a1a1aa' },
});

const LINE_STYLE: Record<NonNullable<ReportLine['style']>, Styles[string]> = {
  total: { backgroundColor: TOTAL, fontFamily: 'Helvetica-Bold' },
  loss: { backgroundColor: LOSS_BG, color: LOSS, fontFamily: 'Helvetica-Bold' },
  gain: { backgroundColor: GAIN_BG, color: GAIN, fontFamily: 'Helvetica-Bold' },
};

const plain = (text: string) => text.replace(/[\u2212\u2013\u2014]/g, '-').replace(/[\u2018\u2019]/g, "'").replace(/\u2026/g, '...');
const num = (v: number) => {
  const text = Math.abs(Math.round(v)).toLocaleString('en-PK');
  return v < -0.5 ? `(${text})` : text;
};

function Points({ points }: { points: ReportPoint[] }) {
  return (
    <View>
      {points.map((p, i) => (
        <View key={i} style={s.bullet} wrap={false}>
          <Text style={s.dot}>•</Text>
          <Text style={s.bulletText}>
            {p.map((part, j) => (
              <Text key={j} style={part.bold ? s.bold : undefined}>
                {plain(part.text)}
              </Text>
            ))}
          </Text>
        </View>
      ))}
    </View>
  );
}

export function FinancialPositionDocument({ ledgerName, report, generatedOn }: FinancialPositionPdfData) {
  const tables = reportTables(report);
  const title = reportTitle(report);

  return (
    <Document title={`Business Financial Position Report - ${title.period}`} author={ledgerName} creator="Credit Ledger">
      <Page size="A4" style={s.page}>
        <Text style={s.title}>One-Page Business Financial Position Report</Text>
        <Text style={s.subtitle}>
          {plain(ledgerName)} | Reporting date: {title.date}
          {report.isCurrent ? ' (month so far)' : ''} | Currency: PKR | Unaudited, from the ledger and owner-provided figures
        </Text>

        {tables.map((t) => (
          <View key={t.title} wrap={false}>
            <Text style={s.section}>{plain(t.title)}</Text>
            <View style={s.table}>
              <View style={[s.row, s.head]}>
                <Text style={[s.cell, s.label]}>Particulars</Text>
                <Text style={[s.cell, s.amount]}>Amount (Rs.)</Text>
              </View>
              {t.lines.map((l, i) => (
                <View key={i} style={[s.row, l.style ? LINE_STYLE[l.style] : {}]}>
                  <Text style={[s.cell, s.label]}>
                    {plain(l.label)}
                    {l.note ? <Text style={l.warn ? [s.note, s.warn] : s.note}>{`   ${plain(l.note)}`}</Text> : null}
                  </Text>
                  <Text style={[s.cell, s.amount]}>{num(l.amount)}</Text>
                </View>
              ))}
            </View>
          </View>
        ))}

        <Text style={s.section}>4. Management Observations</Text>
        <Points points={reportObservations(report)} />
        <Text style={s.section}>5. Next Steps</Text>
        <Points points={reportNextSteps(report)} />

        <View style={s.footer} fixed>
          <Text>
            {plain(ledgerName)} - financial position {title.period} - generated {generatedOn}
          </Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}
