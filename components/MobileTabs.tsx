'use client';

import React, { useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowDownLeft,
  ArrowUpRight,
  LayoutDashboard,
  LayoutGrid,
  Plus,
  Receipt,
  ShoppingCart,
  Truck,
  Undo2,
  UserPlus,
  Users,
} from 'lucide-react';

const starts = (...prefixes: string[]) => (path: string) => prefixes.some((p) => path.startsWith(p));

const TABS = [
  { label: 'Home', href: '/dashboard', icon: LayoutDashboard, match: starts('/dashboard') },
  { label: 'Customers', href: '/customers', icon: Users, match: starts('/customers') },
  { label: 'Vendors', href: '/vendors', icon: Truck, match: starts('/vendors') },
  {
    label: 'More',
    href: '/more',
    icon: LayoutGrid,
    match: starts('/more', '/overdue', '/bills', '/reports', '/returns', '/profit', '/expenses', '/stock', '/account', '/users'),
  },
];

const PLAIN = 'bg-zinc-100 text-zinc-700';
const NEW = [
  { label: 'Sale', hint: 'On credit', href: '/sales/new', icon: Plus, tone: 'bg-zinc-900 text-white' },
  { label: 'Payment', hint: 'Received', href: '/payments/new', icon: ArrowDownLeft, tone: 'bg-emerald-600 text-white' },
  { label: 'Purchase', hint: 'From a vendor', href: '/purchases/new', icon: ShoppingCart, tone: PLAIN },
  { label: 'Pay vendor', hint: 'Payment made', href: '/vendor-payments/new', icon: ArrowUpRight, tone: PLAIN },
  { label: 'Customer return', hint: 'Goods sent back', href: '/returns/new', icon: Undo2, tone: PLAIN },
  { label: 'Vendor return', hint: 'Goods you sent back', href: '/returns/new?side=vendor', icon: Undo2, tone: PLAIN },
  { label: 'Expense', hint: 'Rent, salaries…', href: '/expenses/new', icon: Receipt, tone: PLAIN },
  { label: 'Customer', hint: 'New account', href: '/customers/new', icon: UserPlus, tone: PLAIN },
];

/** Phones: the tabs at the bottom, with + in the middle that opens the list of new entries */
export function MobileTabs() {
  const pathname = usePathname();
  const sheet = useRef<HTMLDialogElement>(null);
  const close = () => sheet.current?.close();

  const tab = ({ label, href, icon: Icon, match }: (typeof TABS)[number]) => {
    const active = match(pathname);
    return (
      <Link
        key={href}
        href={href}
        aria-current={active ? 'page' : undefined}
        className={`flex flex-col items-center justify-center gap-0.5 h-14 text-[11px] font-medium active:opacity-60 ${
          active ? 'text-emerald-700' : 'text-zinc-500'
        }`}
      >
        <Icon className="w-[22px] h-[22px]" strokeWidth={active ? 2.25 : 1.75} />
        {label}
      </Link>
    );
  };

  return (
    <>
      <nav
        aria-label="Main"
        className="app-tabs print:hidden lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-zinc-200 grid grid-cols-5 pb-[env(safe-area-inset-bottom)] select-none"
      >
        {TABS.slice(0, 2).map(tab)}
        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={() => sheet.current?.showModal()}
            aria-label="New entry"
            aria-haspopup="dialog"
            className="w-12 h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-sm active:scale-95 transition-transform"
          >
            <Plus className="w-6 h-6" strokeWidth={2.25} />
          </button>
        </div>
        {TABS.slice(2).map(tab)}
      </nav>

      <dialog
        ref={sheet}
        aria-label="New entry"
        // A tap outside the sheet lands on the dialog itself
        onClick={(e) => e.target === e.currentTarget && close()}
        className="app-sheet lg:hidden m-0 mt-auto w-full max-w-none max-h-[85dvh] bg-transparent overflow-visible"
      >
        <div className="rounded-t-3xl bg-white px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] max-h-[85dvh] overflow-y-auto">
          <div className="mx-auto w-9 h-1 rounded-full bg-zinc-300" aria-hidden="true" />
          <h2 className="mt-3 mb-2 px-1 text-base font-semibold text-zinc-900">New</h2>
          <div className="grid grid-cols-2 gap-2">
            {NEW.map(({ label, hint, href, icon: Icon, tone }) => (
              <Link
                key={href}
                href={href}
                onClick={close}
                transitionTypes={['nav-forward']}
                className="flex items-center gap-3 p-3 rounded-2xl border border-zinc-200 active:bg-zinc-50"
              >
                <span className={`w-10 h-10 shrink-0 rounded-full flex items-center justify-center ${tone}`}>
                  <Icon className="w-5 h-5" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-zinc-900 leading-5">{label}</span>
                  <span className="block text-xs text-zinc-500 truncate">{hint}</span>
                </span>
              </Link>
            ))}
          </div>
          <button type="button" onClick={close} className="mt-3 w-full h-12 rounded-2xl bg-zinc-100 text-zinc-800 text-base font-medium active:bg-zinc-200">
            Cancel
          </button>
        </div>
      </dialog>
    </>
  );
}
