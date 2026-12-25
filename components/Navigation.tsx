'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowRightLeft,
  Scale,
  LayoutDashboard,
  Users,
  AlertCircle,
  FileBarChart,
  Plus,
  ArrowDownLeft,
  ArrowUpRight,
  LogOut,
  Truck,
  CalendarClock,
  ShoppingCart,
  Undo2,
  TrendingUp,
  Receipt,
  Boxes,
} from 'lucide-react';
import { Logo } from './Logo';
import { MobileTabs } from './MobileTabs';
import { SignOutForm } from './SignOutForm';

// Extra links (such as admin pages) come from the server as data, so they are not
// part of the browser code that every user downloads.
export type NavSection = {
  title: string;
  items: { label: string; href: string; icon: React.ReactNode }[];
};

interface NavigationProps {
  isDemo: boolean;
  account: { name: string; subtitle: string } | null;
  extraSection?: NavSection | null;
}

type NavItem = { label: string; href: string; icon: React.ElementType; match: (p: string) => boolean };

const starts = (prefix: string) => (p: string) => p.startsWith(prefix);

const dashboardItem: NavItem = { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard, match: (p) => p === '/dashboard' };
const customersItem: NavItem = { label: 'Customers', href: '/customers', icon: Users, match: starts('/customers') };
const overdueItem: NavItem = { label: 'Overdue', href: '/overdue', icon: AlertCircle, match: starts('/overdue') };
const vendorsItem: NavItem = { label: 'Vendors', href: '/vendors', icon: Truck, match: starts('/vendors') };
const billsItem: NavItem = { label: 'Bills to pay', href: '/bills', icon: CalendarClock, match: starts('/bills') };
const reportItem: NavItem = { label: 'Report', href: '/reports', icon: FileBarChart, match: starts('/reports') };
const returnsItem: NavItem = { label: 'Returns', href: '/returns', icon: Undo2, match: starts('/returns') };
const utilizationItem: NavItem = { label: 'Payment utilization', href: '/payment-utilization', icon: ArrowRightLeft, match: starts('/payment-utilization') };
const positionItem: NavItem = { label: 'Financial position', href: '/financial-position', icon: Scale, match: starts('/financial-position') };
const profitItem: NavItem = { label: 'Profit & loss', href: '/profit', icon: TrendingUp, match: starts('/profit') };
const expensesItem: NavItem = { label: 'Expenses', href: '/expenses', icon: Receipt, match: starts('/expenses') };
const stockItem: NavItem = { label: 'Stock', href: '/stock', icon: Boxes, match: starts('/stock') };

const sidebarSections: { title?: string; items: NavItem[] }[] = [
  { items: [dashboardItem] },
  { title: 'Sales', items: [customersItem, overdueItem] },
  { title: 'Purchases', items: [vendorsItem, billsItem] },
  { title: 'Reports', items: [reportItem, returnsItem, utilizationItem] },
  { title: 'Profit', items: [profitItem, positionItem, expensesItem, stockItem] },
];

const sidebarLink = (active: boolean) =>
  `flex items-center gap-3 h-9 px-3 rounded-lg text-sm font-medium transition-colors ${
    active ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-white hover:bg-zinc-800/60'
  }`;

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <p className="px-3 pt-5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">{children}</p>;
}

export function Navigation({ isDemo, account, extraSection }: NavigationProps) {
  const pathname = usePathname();
  const initial = (account?.name[0] ?? 'D').toUpperCase();
  const accountActive = pathname.startsWith('/account');

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="print:hidden hidden lg:flex flex-col w-60 shrink-0 h-screen sticky top-0 bg-zinc-900 text-zinc-300 border-r border-zinc-800">
        <div className="px-5 h-16 flex items-center border-b border-zinc-800">
          <Link href="/dashboard" aria-label="Credit Ledger home">
            <Logo markClassName="w-8 h-8" textClassName="text-white" />
          </Link>
        </div>

        <div className="p-3 space-y-2">
          <Link
            href="/sales/new"
            className="h-9 rounded-lg bg-white text-zinc-900 hover:bg-zinc-100 text-sm font-medium flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            New Sale
          </Link>
          <Link
            href="/payments/new"
            className="h-9 rounded-lg bg-emerald-600 text-white hover:bg-emerald-500 text-sm font-medium flex items-center justify-center gap-1.5"
          >
            <ArrowDownLeft className="w-4 h-4" />
            Record Payment
          </Link>
          <div className="grid grid-cols-2 gap-2">
            <Link
              href="/purchases/new"
              className="h-8 rounded-lg bg-zinc-800 text-zinc-200 hover:bg-zinc-700 hover:text-white text-xs font-medium flex items-center justify-center gap-1"
            >
              <ShoppingCart className="w-3.5 h-3.5" />
              Purchase
            </Link>
            <Link
              href="/vendor-payments/new"
              className="h-8 rounded-lg bg-zinc-800 text-zinc-200 hover:bg-zinc-700 hover:text-white text-xs font-medium flex items-center justify-center gap-1"
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              Pay vendor
            </Link>
          </div>
        </div>

        <nav className="px-3 py-2 space-y-0.5 flex-1 overflow-y-auto">
          {sidebarSections.map((section, i) => (
            <React.Fragment key={section.title ?? i}>
              {section.title && <SectionTitle>{section.title}</SectionTitle>}
              {section.items.map((item) => {
                const Icon = item.icon;
                const active = item.match(pathname);
                return (
                  <Link key={item.href} href={item.href} aria-current={active ? 'page' : undefined} className={sidebarLink(active)}>
                    <Icon className={`w-4 h-4 ${active ? 'text-emerald-400' : ''}`} />
                    {item.label}
                  </Link>
                );
              })}
            </React.Fragment>
          ))}

          {extraSection && (
            <>
              <SectionTitle>{extraSection.title}</SectionTitle>
              {extraSection.items.map((item) => {
                const active = pathname.startsWith(item.href);
                return (
                  <Link key={item.href} href={item.href} aria-current={active ? 'page' : undefined} className={sidebarLink(active)}>
                    <span className={`flex ${active ? 'text-emerald-400' : ''}`}>{item.icon}</span>
                    {item.label}
                  </Link>
                );
              })}
            </>
          )}
        </nav>

        <div className="p-3 border-t border-zinc-800 flex items-center gap-1">
          {account ? (
            <Link
              href="/account"
              title="Account and password"
              className={`flex-1 min-w-0 flex items-center gap-3 p-1.5 -m-0.5 rounded-lg transition-colors ${
                accountActive ? 'bg-zinc-800' : 'hover:bg-zinc-800/60'
              }`}
            >
              <span className="w-8 h-8 rounded-full bg-zinc-700 text-white text-sm font-medium flex items-center justify-center shrink-0">
                {initial}
              </span>
              <span className="min-w-0">
                <span className="block text-sm text-zinc-200 truncate">{account.name}</span>
                <span className="block text-xs text-zinc-500 truncate">{account.subtitle}</span>
              </span>
            </Link>
          ) : (
            <div className="flex-1 min-w-0 flex items-center gap-3 p-1.5">
              <span className="w-8 h-8 rounded-full bg-zinc-700 text-white text-sm font-medium flex items-center justify-center shrink-0">
                {initial}
              </span>
              <span className="text-sm text-zinc-300">{isDemo ? 'Demo mode' : 'Signed in'}</span>
            </div>
          )}
          {!isDemo && (
            <SignOutForm>
              <button
                type="submit"
                title="Sign out"
                aria-label="Sign out"
                className="w-8 h-8 shrink-0 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 flex items-center justify-center"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </SignOutForm>
          )}
        </div>
      </aside>

      <MobileTabs />
    </>
  );
}
