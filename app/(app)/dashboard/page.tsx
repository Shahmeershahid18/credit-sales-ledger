import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { getDashboard, getMonthFlows, getProfitMonths } from '@/lib/queries';
import { ContactKind, SIDES } from '@/lib/contacts';
import { formatDate, formatRs, getCurrentMonthStr, getTodayDateStr, isValidMonthStr, shiftMonth } from '@/lib/format';
import { InstallApp } from '@/components/InstallApp';
import { LogoMark } from '@/components/Logo';
import { StatCard } from '@/components/StatCard';
import { AgingChart } from '@/components/AgingChart';
import { TopCustomersChart } from '@/components/TopCustomersChart';
import { MonthlySummary } from '@/components/MonthlySummary';
import { MonthlyTrendChart } from '@/components/MonthlyTrendChart';
import { ProfitSummary } from '@/components/ProfitSummary';
import { PageHeader, buttonClass, cardClass } from '@/components/ui';
import { ArrowDownLeft, ArrowUpRight, CalendarClock, Plus, Receipt, Scale, TrendingUp, Truck, UserPlus } from 'lucide-react';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Dashboard' };

const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

const TREND_MONTHS = 6;

interface DashboardPageProps {
  searchParams: Promise<{ side?: string; month?: string }>;
}

export default async function DashboardPage({ searchParams }: DashboardPageProps) {
  const { side, month } = await searchParams;
  const currentMonth = getCurrentMonthStr();
  // Month shown in the summary card: any past month, never a future one
  const summaryMonth = isValidMonthStr(month) && month < currentMonth ? month : currentMonth;
  const trendFrom = shiftMonth(currentMonth, -(TREND_MONTHS - 1));
  const flowsFrom = [trendFrom, shiftMonth(summaryMonth, -1)].sort()[0];

  const [data, flows, profit] = await Promise.all([
    getDashboard(),
    getMonthFlows(flowsFrom, currentMonth),
    getProfitMonths(shiftMonth(summaryMonth, -1), summaryMonth),
  ]);
  const trend = flows.filter((f) => f.month >= trendFrom);
  const flowOf = (m: string) => flows.find((f) => f.month === m)!;

  const dashboardHref = (params: { month?: string; side?: string }) => {
    const q = new URLSearchParams();
    if (params.side === 'vendor') q.set('side', 'vendor');
    if (params.month && params.month !== currentMonth) q.set('month', params.month);
    const qs = q.toString();
    return qs ? `/dashboard?${qs}` : '/dashboard';
  };
  const receive = data.customer;
  const pay = data.vendor;

  const hasVendors = pay.customerCount > 0;
  const chartKind: ContactKind = side === 'vendor' ? 'vendor' : 'customer';
  const chartStats = data[chartKind];
  const chartTerms = SIDES[chartKind];
  // Each party's sales and purchases are netted first, so money is never counted on both sides
  const { toReceive, toPay, receiveParties, payParties } = data.net;
  const net = toReceive - toPay;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        appTitle="Credit Ledger"
        appLeading={<LogoMark className="w-8 h-8" />}
        appActions={null}
        description={formatDate(getTodayDateStr())}
        actions={
          <>
            <Link href="/customers/new" className={buttonClass('secondary')}>
              <UserPlus className="w-4 h-4" />
              New Customer
            </Link>
            <Link href="/vendors/new" className={buttonClass('secondary')}>
              <Truck className="w-4 h-4" />
              New Vendor
            </Link>
          </>
        }
      />

      <InstallApp banner />

      {receive.customerCount === 0 && !hasVendors ? (
        <GettingStarted />
      ) : (
        <>
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
            <StatCard
              label="To receive"
              value={formatRs(toReceive)}
              icon={ArrowDownLeft}
              variant={receive.totalOverdue > 0 ? 'danger' : toReceive > 0 ? 'warning' : 'default'}
              subtext={
                receive.totalOverdue > 0
                  ? `${formatRs(receive.totalOverdue)} overdue`
                  : `${plural(receiveParties, 'party', 'parties')} owe you`
              }
            />
            <StatCard
              label="To pay"
              value={formatRs(toPay)}
              icon={ArrowUpRight}
              variant={pay.totalOverdue > 0 ? 'danger' : toPay > 0 ? 'warning' : 'default'}
              subtext={
                !hasVendors && toPay === 0
                  ? 'No vendors yet'
                  : pay.totalOverdue > 0
                  ? `${formatRs(pay.totalOverdue)} overdue`
                  : `${plural(payParties, 'party', 'parties')} to pay`
              }
            />
            <StatCard
              label="Net position"
              value={formatRs(net)}
              icon={Scale}
              variant={net >= 0 ? 'success' : 'danger'}
              subtext={net >= 0 ? 'Owed to you, after what you owe' : 'You owe more than you are owed'}
            />
            <DueSoonCard receive={receive.dueThisWeek} pay={pay.dueThisWeek} />
          </div>

          <MonthlySummary
            flow={flowOf(summaryMonth)}
            previous={flowOf(shiftMonth(summaryMonth, -1))}
            isCurrentMonth={summaryMonth === currentMonth}
            prevHref={dashboardHref({ side, month: shiftMonth(summaryMonth, -1) })}
            nextHref={summaryMonth < currentMonth ? dashboardHref({ side, month: shiftMonth(summaryMonth, 1) }) : null}
            reportHref={`/reports?${side === 'vendor' ? 'side=vendor&' : ''}month=${summaryMonth}`}
          >
            <MonthlyTrendChart data={trend} selected={summaryMonth} query={side === 'vendor' ? 'side=vendor' : undefined} />
          </MonthlySummary>

          {profit ? (
            <ProfitSummary
              month={profit[1]}
              previous={profit[0]}
              isCurrentMonth={summaryMonth === currentMonth}
              actions={
                <>
                  <Link href="/expenses/new" aria-label="Add expense" className="h-9 px-2.5 rounded-lg text-sm font-medium text-zinc-600 hover:bg-zinc-100 inline-flex items-center gap-1.5">
                    <Receipt className="w-4 h-4" />
                    <span className="hidden sm:inline">Add expense</span>
                  </Link>
                  <Link
                    href={`/profit?month=${summaryMonth}`}
                    className="h-9 px-2.5 rounded-lg text-sm font-medium text-emerald-700 hover:bg-emerald-50 inline-flex items-center gap-1.5"
                  >
                    <TrendingUp className="w-4 h-4" />
                    Profit report
                  </Link>
                </>
              }
            />
          ) : (
            <p className={`${cardClass} px-4 py-3 text-sm text-amber-800`}>
              Profit and loss needs a database update: run <code className="font-mono text-xs">supabase/migrations/20261122000000_profit.sql</code> in the
              Supabase SQL Editor.
            </p>
          )}

          <section className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <nav aria-label="Dashboard side" className="flex gap-1 p-1 rounded-lg bg-zinc-100 self-start">
                {(['customer', 'vendor'] as const).map((k) => {
                  const active = k === chartKind;
                  return (
                    <Link
                      key={k}
                      href={dashboardHref({ side: k, month: summaryMonth })}
                      scroll={false}
                      aria-current={active ? 'page' : undefined}
                      className={`h-8 px-4 rounded-md text-sm font-medium flex items-center ${
                        active ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
                      }`}
                    >
                      {k === 'vendor' ? 'Payables' : 'Receivables'}
                    </Link>
                  );
                })}
              </nav>
              <p className="text-xs text-zinc-500">
                {chartTerms.totalLabel} <span className="font-medium text-zinc-900 tabular-nums">{formatRs(chartStats.totalCreditSale)}</span>
                {' · '}
                {chartTerms.paidLabel} <span className="font-medium text-zinc-900 tabular-nums">{formatRs(chartStats.totalReceived)}</span>
                {chartStats.totalAdvance > 0 && (
                  <>
                    {' · '}Advance <span className="font-medium text-zinc-900 tabular-nums">{formatRs(chartStats.totalAdvance)}</span>
                  </>
                )}
              </p>
            </div>

            {chartKind === 'vendor' && !hasVendors ? (
              <div className={`${cardClass} p-6 text-center`}>
                <p className="text-sm font-medium text-zinc-900">No vendors yet</p>
                <p className="text-sm text-zinc-500 mt-1">Add the suppliers you buy from on credit to track what you owe them.</p>
                <Link href="/vendors/new" className={buttonClass('primary', 'mt-4')}>
                  <Truck className="w-4 h-4" />
                  Add vendor
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <AgingChart
                  data={chartStats.agingSummary}
                  title={chartTerms.agingTitle}
                  totalLabel={chartKind === 'vendor' ? 'Payable' : 'Receivable'}
                  compact
                />
                <TopCustomersChart kind={chartKind} customers={chartStats.topCustomers} />
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function DueSoonCard({ receive, pay }: { receive: number; pay: number }) {
  return (
    <div className={`${cardClass} p-4 sm:p-5`}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs sm:text-sm font-medium text-zinc-500">Due in 7 days</p>
        <span className="hidden sm:flex w-8 h-8 rounded-lg items-center justify-center shrink-0 bg-zinc-100 text-zinc-600">
          <CalendarClock className="w-4 h-4" />
        </span>
      </div>
      <dl className="mt-2 space-y-1 text-sm">
        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-zinc-500">Receive</dt>
          <dd className="font-semibold text-zinc-900 tabular-nums">{formatRs(receive)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-zinc-500">Pay</dt>
          <dd className="font-semibold text-zinc-900 tabular-nums">{formatRs(pay)}</dd>
        </div>
      </dl>
    </div>
  );
}

function GettingStarted() {
  const steps = [
    { title: 'Add customers and vendors', text: 'Who you sell to on credit, and who you buy from.', href: '/customers/new', cta: 'Add customer', icon: UserPlus },
    { title: 'Record sales and purchases', text: 'Material, quantity, rate and credit days.', href: '/sales/new', cta: 'New sale', icon: Plus },
    { title: 'Record payments', text: 'Received and paid, applied to the oldest bill first.', href: '/payments/new', cta: 'Record payment', icon: ArrowDownLeft },
  ];

  return (
    <div className={`${cardClass} p-5 sm:p-6`}>
      <h2 className="text-base font-semibold text-zinc-900">Get started</h2>
      <p className="text-sm text-zinc-500 mt-1">Your ledger is empty. Three steps to your first report:</p>
      <ol className="mt-5 grid gap-3 md:grid-cols-3">
        {steps.map((step, i) => {
          const Icon = step.icon;
          return (
            <li key={step.title} className="rounded-lg border border-zinc-200 p-4 flex flex-col">
              <span className="text-xs font-medium text-zinc-400">Step {i + 1}</span>
              <p className="mt-1 font-medium text-zinc-900">{step.title}</p>
              <p className="text-sm text-zinc-500 mt-0.5 flex-1">{step.text}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link href={step.href} className={buttonClass(i === 0 ? 'primary' : 'secondary')}>
                  <Icon className="w-4 h-4" />
                  {step.cta}
                </Link>
                {i === 0 && (
                  <Link href="/vendors/new" className={buttonClass('secondary')}>
                    <Truck className="w-4 h-4" />
                    Add vendor
                  </Link>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
