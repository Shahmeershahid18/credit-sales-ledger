import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { getStockCounts } from '@/lib/queries';
import { formatDate, formatMonth, formatRs, getCurrentMonthStr, getTodayDateStr, monthRange, shiftMonth } from '@/lib/format';
import { STOCK_CATEGORIES, categoryValue } from '@/lib/stock';
import { PageHeader, buttonClass, cardClass } from '@/components/ui';
import { ClipboardList, FileDown, Pencil, Plus, Tags } from 'lucide-react';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Stock' };

const SHOWN_MONTHS = 12;

const GRID = 'lg:grid-cols-[1.3fr_repeat(5,1fr)_1.1fr_4.5rem]';

/** Month-end stock counts: the closing stock of each month, used for the exact profit */
export default async function StockPage() {
  const counts = await getStockCounts();
  const thisMonth = getCurrentMonthStr();
  const lastMonth = shiftMonth(thisMonth, -1);
  const byMonth = new Map(counts.map((c) => [c.month, c]));

  // Early in a month, the count still to do is usually last month's closing stock
  const dueMonth = Number(getTodayDateStr().slice(8, 10)) <= 10 && !byMonth.has(lastMonth) ? lastMonth : thisMonth;
  const months = [
    ...new Set([...monthRange(shiftMonth(thisMonth, -(SHOWN_MONTHS - 1)), thisMonth), ...counts.map((c) => c.month)]),
  ].sort((a, b) => b.localeCompare(a));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Stock"
        description="Closing stock at the end of each month"
        actions={
          <>
            <Link href="/profit/cost-prices" className={buttonClass('secondary')}>
              <Tags className="w-4 h-4" />
              Cost prices
            </Link>
            <Link href={`/stock/${dueMonth}`} className={buttonClass('primary')}>
              <Plus className="w-4 h-4" />
              {byMonth.has(dueMonth) ? `Update ${formatMonth(dueMonth)}` : `Count stock · ${formatMonth(dueMonth)}`}
            </Link>
          </>
        }
      />

      <section className={`${cardClass} p-4 sm:p-5 text-sm text-zinc-600 space-y-2`}>
        <h2 className="text-sm font-semibold text-zinc-900 flex items-center gap-2">
          <ClipboardList className="w-4 h-4 text-zinc-500" />
          How stock gives the exact profit
        </h2>
        <p>
          At the end of each month, count what you have in each category (raw material, semi-finished goods, finished goods, packing
          material and waste / rejected) and enter it here. The cost of what you sold that month is then <span className="font-medium text-zinc-900">opening stock + purchases − closing stock</span>,
          which includes waste, labour in stock and every rate change.
        </p>
        <p>
          A month&apos;s opening stock is the month before&apos;s closing stock. To start, also count the month before the first
          month you want exact (for example {formatMonth(shiftMonth(lastMonth, -1))} for {formatMonth(lastMonth)}). Until a month
          and the month before are both counted, its profit is estimated from your{' '}
          <Link href="/profit/cost-prices" className="font-medium text-emerald-700 hover:text-emerald-800">
            cost prices
          </Link>
          .
        </p>
      </section>

      <section className={`${cardClass} overflow-hidden`}>
        <div className={`hidden lg:grid ${GRID} gap-3 px-4 py-2.5 bg-zinc-50 border-b border-zinc-200 text-xs font-medium text-zinc-500`}>
          <span>End of month</span>
          {STOCK_CATEGORIES.map((k) => (
            <span key={k.kind} className="text-right">
              {k.label}
            </span>
          ))}
          <span className="text-right">Closing stock</span>
          <span />
        </div>
        <ul className="divide-y divide-zinc-100">
          {months.map((m) => {
            const c = byMonth.get(m);
            const prev = byMonth.get(shiftMonth(m, -1));
            const change = c && prev ? c.total - prev.total : null;
            return (
              <li key={m} className={`px-4 py-3 flex lg:grid ${GRID} items-center gap-3`}>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-zinc-900">{formatMonth(m)}</p>
                  <p className="text-xs text-zinc-500">
                    {c ? `${c.items.length} ${c.items.length === 1 ? 'line' : 'lines'} · ${c.count_date ? `counted ${formatDate(c.count_date)}` : `saved ${formatDate(c.updated_at.slice(0, 10))}`}` : m === thisMonth ? 'Month in progress' : 'Not counted'}
                  </p>
                </div>
                {c ? (
                  <>
                    {STOCK_CATEGORIES.map((k) => {
                      const v = categoryValue(c.items, k.kind);
                      return (
                        <span key={k.kind} className={`hidden lg:block text-right text-sm tabular-nums ${v ? 'text-zinc-700' : 'text-zinc-300'}`}>
                          {v ? formatRs(v) : '—'}
                        </span>
                      );
                    })}
                    <span className="text-right text-sm font-semibold tabular-nums text-zinc-900">
                      {formatRs(c.total)}
                      {change !== null && (
                        <span className={`block text-xs font-normal ${change >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                          {`${change >= 0 ? '▲ +' : '▼ −'}${formatRs(Math.abs(change))}`}
                        </span>
                      )}
                    </span>
                    <div className="flex justify-end">
                      <a
                        href={`/stock/${m}/pdf`}
                        aria-label={`Download the stock sheet PDF for ${formatMonth(m)}`}
                        title="Stock sheet PDF"
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100"
                      >
                        <FileDown className="w-4 h-4" />
                      </a>
                      <Link
                        href={`/stock/${m}`}
                        aria-label={`Edit the stock count for ${formatMonth(m)}`}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100"
                      >
                        <Pencil className="w-4 h-4" />
                      </Link>
                    </div>
                  </>
                ) : (
                  <Link href={`/stock/${m}`} className="lg:col-start-7 lg:col-span-2 justify-self-end text-sm font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap">
                    Enter stock
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
