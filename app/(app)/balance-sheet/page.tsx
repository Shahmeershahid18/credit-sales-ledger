import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { AlertTriangle, Boxes, Plus, TrendingUp } from 'lucide-react';
import { getBalanceSheet } from '@/lib/queries';
import { formatMonth, formatRs } from '@/lib/format';
import { parseReportParams } from '@/lib/report-params';
import { balanceSheetGaps, balanceSheetPeriod, balanceSheetSections, type SheetLine } from '@/lib/balance-sheet';
import { MonthPicker } from '@/components/MonthPicker';
import { YearPicker } from '@/components/YearPicker';
import { TabNav } from '@/components/TabNav';
import { PdfActions } from '@/components/PdfActions';
import { CashBalanceForm } from '@/components/CashBalanceForm';
import { PageHeader, buttonClass, cardClass } from '@/components/ui';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Balance sheet' };

const MIGRATION = 'supabase/migrations/20261220000000_balance_sheet.sql';

interface BalanceSheetPageProps {
  // ?month=YYYY-MM (the default) or ?year=YYYY
  searchParams: Promise<{ month?: string; year?: string }>;
}

/** Assets, liabilities and capital at the end of a month or a year, and the profit they show */
export default async function BalanceSheetPage({ searchParams }: BalanceSheetPageProps) {
  const raw = await searchParams;
  const params = parseReportParams({ month: raw.month, year: raw.year });
  const period = balanceSheetPeriod(params);
  const sheet = await getBalanceSheet(period);
  const sections = balanceSheetSections(sheet);
  const gaps = balanceSheetGaps(sheet);
  const { end } = sheet;
  const monthName = formatMonth(period.month);
  const query = period.yearly ? `year=${period.year}` : `month=${period.month}`;
  const thisYear = params.thisYear;
  const isCurrent = period.month === params.thisMonth;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Balance sheet"
        appBackHref="/more"
        appDescription={isCurrent ? `${monthName} so far` : `End of ${monthName}`}
        description={`Assets, liabilities and capital ${isCurrent ? `today, ${monthName}` : `at the end of ${monthName}`}`}
        actions={
          <>
            {period.yearly ? (
              <YearPicker year={period.year} thisYear={thisYear} basePath="/balance-sheet" />
            ) : (
              <MonthPicker currentMonth={period.month} basePath="/balance-sheet" />
            )}
            <PdfActions href={`/balance-sheet/pdf?${query}`} label="Download PDF" title={`Balance sheet · ${period.yearly ? period.year : monthName}`} variant="success" />
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <TabNav
          label="Period"
          items={[
            { label: 'Monthly', href: `/balance-sheet?month=${period.month}`, active: !period.yearly },
            { label: 'Yearly', href: `/balance-sheet?year=${period.year}`, active: period.yearly },
          ]}
        />
        <Link href={`/profit?month=${period.month}`} className="text-sm font-medium text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1">
          <TrendingUp className="w-4 h-4" />
          Profit and loss
        </Link>
      </div>

      {gaps.includes('update') && (
        <p className={`${cardClass} p-4 text-sm text-amber-800 flex gap-2.5`}>
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            To enter cash and bank, assets and advances, the database needs an update. Run <code className="font-mono text-xs">{MIGRATION}</code> in the
            Supabase SQL Editor, then reload this page. Everything else below is already up to date.
          </span>
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <div className="space-y-4">
          {!sheet.needsUpdate && (
            <section className={`${cardClass} p-4 sm:p-5`}>
              <h2 className="text-sm font-semibold text-zinc-900">Cash and bank at the end of {monthName}</h2>
              <div className="mt-3">
                <CashBalanceForm key={period.month} month={period.month} saved={end.cash?.month === period.month ? end.cash : null} />
              </div>
            </section>
          )}
          {gaps.includes('stock') && (
            <p className={`${cardClass} p-4 text-sm text-zinc-700 flex flex-wrap items-center gap-3`}>
              <span className="flex-1 min-w-[14rem]">
                {end.stock
                  ? `There is no stock count for ${monthName}, so the ${formatMonth(end.stock.month)} count is used.`
                  : 'There is no stock count yet, so stock counts as 0.'}
              </span>
              <Link href={`/stock/${period.month}`} className={buttonClass('secondary')}>
                <Boxes className="w-4 h-4" />
                Count stock
              </Link>
            </p>
          )}
          <Section {...sections[0]} />
          <Section {...sections[1]} />
        </div>
        <div className="space-y-4">
          <Section {...sections[2]} />
          <Section {...sections[3]} footer="Both figures leave out money you put in or took out. They differ when cash, stock or assets were not entered, when costs were estimated, or because opening balances from before you started count on the balance sheet only." />
          <p className="text-xs text-zinc-500 flex flex-wrap items-center gap-x-3 gap-y-2">
            Machinery, other assets and rent paid ahead are entered on the Expenses page.
            <Link href="/expenses/new?type=asset" className="font-medium text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1">
              <Plus className="w-3.5 h-3.5" />
              Asset
            </Link>
            <Link href="/expenses/new?type=advance" className="font-medium text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1">
              <Plus className="w-3.5 h-3.5" />
              Advance
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

const LINE_STYLE: Record<NonNullable<SheetLine['style']> | 'row', string> = {
  row: 'text-zinc-700',
  total: 'bg-zinc-50 font-semibold text-zinc-900',
  highlight: 'bg-amber-50/70 text-zinc-900',
  grand: 'bg-emerald-50 font-semibold text-emerald-900',
};

function Section({ title, lines, footer }: { title: string; lines: SheetLine[]; footer?: string }) {
  return (
    <section className={`${cardClass} overflow-hidden`}>
      <h2 className="px-4 py-3 border-b border-zinc-100 text-sm font-semibold text-zinc-900">{title}</h2>
      <ul className="divide-y divide-zinc-100">
        {lines.map((l) => (
          <li key={l.label} className={`px-4 py-2.5 flex items-start justify-between gap-3 text-sm ${LINE_STYLE[l.style ?? 'row']}`}>
            <span className="min-w-0">
              {l.label}
              {l.note && <span className={`block text-xs ${/Not entered|No stock/.test(l.note) ? 'text-amber-700' : 'text-zinc-500'}`}>{l.note}</span>}
            </span>
            <span className={`tabular-nums whitespace-nowrap ${l.amount < 0 ? 'text-rose-700' : ''}`}>
              {l.bracket ? `(${formatRs(l.amount)})` : formatRs(l.amount)}
            </span>
          </li>
        ))}
      </ul>
      {footer && <p className="px-4 py-3 border-t border-zinc-100 text-xs text-zinc-500">{footer}</p>}
    </section>
  );
}
