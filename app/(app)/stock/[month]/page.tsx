import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getMaterials, getStockCount, getStockCounts } from '@/lib/queries';
import { addDays, formatMonth, getCurrentMonthStr, getTodayDateStr, isValidMonthStr, nextMonthStart, shiftMonth } from '@/lib/format';
import { StockCountForm } from '@/components/StockCountForm';
import { PageHeader, buttonClass, cardClass } from '@/components/ui';
import { FileDown } from 'lucide-react';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Stock count' };

/** /stock/2026-11: the stock in hand at the end of that month */
export default async function StockCountPage({ params }: { params: Promise<{ month: string }> }) {
  const { month } = await params;
  if (!isValidMonthStr(month) || month > getCurrentMonthStr()) notFound();

  const [count, counts, { materials }] = await Promise.all([getStockCount(month), getStockCounts(), getMaterials()]);
  // A new count starts from the latest earlier count's items and rates
  const earlier = count ? null : counts.find((c) => c.month < month) ?? null;

  // Today while the month is running, else its last day
  const monthEnd = addDays(nextMonthStart(month), -1);
  const today = getTodayDateStr();

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <PageHeader
        title={`Closing stock · ${formatMonth(month)}`}
        description={`Stock in hand at the end of ${formatMonth(month)}. It is also the opening stock of ${formatMonth(shiftMonth(month, 1))}.`}
        backHref="/stock"
        actions={
          count && (
            // A plain link: the browser downloads the file the route sends
            <a href={`/stock/${month}/pdf`} className={buttonClass('secondary')}>
              <FileDown className="w-4 h-4" />
              Stock sheet PDF
            </a>
          )
        }
      />
      <div className={`${cardClass} p-5 sm:p-6`}>
        <StockCountForm
          month={month}
          count={count}
          template={earlier?.items ?? []}
          templateMonth={earlier?.month ?? null}
          defaultDate={today < monthEnd ? today : monthEnd}
          materials={materials.map(({ name, unit, rate, purchase_rate, cost_price }) => ({ name, unit, rate, purchase_rate, cost_price }))}
        />
      </div>
    </div>
  );
}
