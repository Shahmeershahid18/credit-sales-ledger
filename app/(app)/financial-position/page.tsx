import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { AlertTriangle, Boxes, ChevronRight, TrendingUp } from 'lucide-react';
import { getFinancialReport } from '@/lib/queries';
import { formatMonth, formatRs, getCurrentMonthStr, isValidMonthStr } from '@/lib/format';
import {
  periodLabel,
  periodStart,
  reportNextSteps,
  reportObservations,
  reportTables,
  reportTitle,
  type ReportLine,
  type ReportPoint,
} from '@/lib/financial-position';
import { MonthPicker } from '@/components/MonthPicker';
import { TabNav } from '@/components/TabNav';
import { PdfActions } from '@/components/PdfActions';
import { OwnerFiguresForm, SavedFiguresList } from '@/components/OwnerFiguresForm';
import { PageHeader, buttonClass, cardClass } from '@/components/ui';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Financial position' };

const PROFIT_MIGRATION = 'supabase/migrations/20261122000000_profit.sql';
const MIGRATION = 'supabase/migrations/20261221000000_financial_position.sql';

interface FinancialPositionPageProps {
  // ?month=YYYY-MM, and range=month for the month alone or range=all since the first month (the default is the year to date)
  searchParams: Promise<{ month?: string; range?: string }>;
}

/** The one-page business financial position report: performance, assets and liabilities, capital */
export default async function FinancialPositionPage({ searchParams }: FinancialPositionPageProps) {
  const raw = await searchParams;
  const thisMonth = getCurrentMonthStr();
  const month = isValidMonthStr(raw.month) && raw.month <= thisMonth ? raw.month : thisMonth;
  const range = raw.range === 'month' || raw.range === 'all' ? raw.range : 'ytd';
  const data = await getFinancialReport(month, range);

  if (!data) {
    return (
      <div className="space-y-6">
        <PageHeader title="Financial position" appBackHref="/more" />
        <p className={`${cardClass} p-5 text-sm text-amber-800`}>
          This report needs a database update. Run <code className="font-mono text-xs">{PROFIT_MIGRATION}</code> and the files after it in the
          Supabase SQL Editor, then reload this page.
        </p>
      </div>
    );
  }

  const { report, savedFigures, needsUpdate } = data;
  const { position } = report;
  // Before the migration there is no figures form to jump to
  const tables = reportTables(report).map((t) => ({
    ...t,
    lines: needsUpdate ? t.lines.map((l) => (l.href === '#figures' ? { ...l, href: undefined } : l)) : t.lines,
  }));
  const title = reportTitle(report);
  const monthName = formatMonth(month);
  const query = range === 'ytd' ? undefined : `range=${range}`;
  const pdfQuery = `month=${month}${query ? `&${query}` : ''}`;
  const ytdLabel = periodLabel(periodStart(month, 'ytd', report.firstMonth), month);
  const allLabel = periodLabel(periodStart(month, 'all', report.firstMonth), month);
  const stockMissing = !position.stock || position.stock.month !== month;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Financial position"
        appBackHref="/more"
        appDescription={`Reporting date ${title.date}`}
        description={`One-page report · reporting date ${title.date}${report.isCurrent ? ' (month so far)' : ''}`}
        actions={
          <>
            <MonthPicker currentMonth={month} query={query} basePath="/financial-position" />
            <PdfActions href={`/financial-position/pdf?${pdfQuery}`} label="Download PDF" title={`Financial position · ${title.period}`} variant="success" />
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <TabNav
          label="Period"
          items={[
            { label: 'Year to date', href: `/financial-position?month=${month}`, active: range === 'ytd' },
            { label: 'Month only', href: `/financial-position?month=${month}&range=month`, active: range === 'month' },
            ...(allLabel !== ytdLabel
              ? [{ label: 'Since start', href: `/financial-position?month=${month}&range=all`, active: range === 'all' }]
              : []),
          ]}
        />
        <Link href={`/profit?month=${month}`} className="text-sm font-medium text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1">
          <TrendingUp className="w-4 h-4" />
          Profit and loss
        </Link>
      </div>

      {needsUpdate && (
        <p className={`${cardClass} p-4 text-sm text-amber-800 flex gap-2.5`}>
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            To enter cash and bank, machinery and prepaid (advance rent), the database needs an update. Run <code className="font-mono text-xs">{MIGRATION}</code> in the
            Supabase SQL Editor, then reload this page. Everything else below is already up to date.
          </span>
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <Table {...tables[0]} />
        <div className="space-y-4">
          <Table {...tables[1]} />
          {!needsUpdate && (
            <section id="figures" className={`${cardClass} p-4 sm:p-5 scroll-mt-20`}>
              <h2 className="text-sm font-semibold text-zinc-900">Your figures for the end of {monthName}</h2>
              <div className="mt-3">
                <OwnerFiguresForm
                  // Saving the first time or removing starts the form afresh from the figures the report now uses
                  key={`${month}-${position.figures?.month === month ? 'saved' : position.figures?.month ?? 'none'}`}
                  month={month}
                  saved={position.figures?.month === month ? position.figures : null}
                  earlier={position.figures?.month !== month ? position.figures : null}
                />
              </div>
              {savedFigures.length > 0 && (
                <div className="mt-4">
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">Saved months</h3>
                  <SavedFiguresList list={savedFigures} current={month} query={query} />
                </div>
              )}
            </section>
          )}
          {stockMissing && (
            <p className={`${cardClass} p-4 text-sm text-zinc-700 flex flex-wrap items-center gap-3`}>
              <span className="flex-1 min-w-[14rem]">
                {position.stock
                  ? `There is no stock count for ${monthName}, so the ${formatMonth(position.stock.month)} count is used.`
                  : 'There is no stock count yet, so stock counts as 0.'}
              </span>
              <Link href={`/stock/${month}`} className={buttonClass('secondary')}>
                <Boxes className="w-4 h-4" />
                Count stock
              </Link>
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <Table {...tables[2]} />
        <div className="space-y-4">
          <Points title="4. Management observations" points={reportObservations(report)} />
          <Points title="5. Next steps" points={reportNextSteps(report)} />
        </div>
      </div>
    </div>
  );
}

const LINE_STYLE: Record<NonNullable<ReportLine['style']> | 'row', string> = {
  row: 'text-zinc-700',
  total: 'bg-sky-50/70 font-semibold text-zinc-900',
  loss: 'bg-rose-50 font-semibold text-rose-700',
  gain: 'bg-emerald-50 font-semibold text-emerald-800',
};

const amount = (v: number) => (v < -0.5 ? `(${formatRs(-v)})` : formatRs(v));

function Table({ title, lines }: { title: string; lines: ReportLine[] }) {
  return (
    <section className={`${cardClass} overflow-hidden`}>
      <h2 className="px-4 py-3 border-b border-zinc-100 text-sm font-semibold text-zinc-900">{title}</h2>
      <ul className="divide-y divide-zinc-100">
        {lines.map((l) => {
          const body = (
            <>
              <span className="min-w-0">
                {l.label}
                {l.note && <span className={`block text-xs font-normal ${l.warn ? 'text-amber-700' : 'text-zinc-500'}`}>{l.note}</span>}
              </span>
              <span className="flex items-center gap-1 tabular-nums whitespace-nowrap">
                {amount(l.amount)}
                {l.href && <ChevronRight className="w-4 h-4 -mr-1 text-zinc-400" aria-hidden />}
              </span>
            </>
          );
          const row = `px-4 py-2.5 flex items-start justify-between gap-3 text-sm ${LINE_STYLE[l.style ?? 'row']}`;
          return (
            <li key={l.label}>
              {l.href ? (
                <Link href={l.href} className={`${row} hover:bg-zinc-50`} title="Open where this figure comes from">
                  {body}
                </Link>
              ) : (
                <div className={row}>{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Points({ title, points }: { title: string; points: ReportPoint[] }) {
  return (
    <section className={`${cardClass} p-4 sm:p-5`}>
      <h2 className="text-sm font-semibold text-zinc-900">{title}</h2>
      <ul className="mt-3 space-y-2 text-sm text-zinc-700 list-disc pl-5">
        {points.map((p, i) => (
          <li key={i}>
            {p.map((part, j) => (part.bold ? <strong key={j} className="font-semibold text-zinc-900">{part.text}</strong> : <span key={j}>{part.text}</span>))}
          </li>
        ))}
      </ul>
    </section>
  );
}
