import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import {
  AlertCircle,
  ArrowRightLeft,
  Boxes,
  CalendarClock,
  ChevronRight,
  FileBarChart,
  LogOut,
  LucideIcon,
  Receipt,
  Scale,
  Tags,
  TrendingUp,
  Undo2,
  UserCog,
} from 'lucide-react';
import { getAuthState } from '@/lib/auth';
import { displayName } from '@/lib/format';
import { pushPublicKey } from '@/lib/notifications';
import { InstallApp } from '@/components/InstallApp';
import { NotificationSettings } from '@/components/NotificationSettings';
import { SignOutForm } from '@/components/SignOutForm';
import { PageHeader, cardClass } from '@/components/ui';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'More' };

type Item = { label: string; href: string; icon: LucideIcon; tone: string };

const GROUPS: { title: string; items: Item[] }[] = [
  {
    title: 'Payments',
    items: [
      { label: 'Overdue', href: '/overdue', icon: AlertCircle, tone: 'bg-rose-50 text-rose-700' },
      { label: 'Bills to pay', href: '/bills', icon: CalendarClock, tone: 'bg-amber-50 text-amber-700' },
    ],
  },
  {
    title: 'Reports',
    items: [
      { label: 'Report', href: '/reports', icon: FileBarChart, tone: 'bg-sky-50 text-sky-700' },
      { label: 'Returns', href: '/returns', icon: Undo2, tone: 'bg-sky-50 text-sky-700' },
      { label: 'Payment utilization', href: '/payment-utilization', icon: ArrowRightLeft, tone: 'bg-sky-50 text-sky-700' },
    ],
  },
  {
    title: 'Profit',
    items: [
      { label: 'Profit & loss', href: '/profit', icon: TrendingUp, tone: 'bg-emerald-50 text-emerald-700' },
      { label: 'Financial position', href: '/financial-position', icon: Scale, tone: 'bg-emerald-50 text-emerald-700' },
      { label: 'Expenses', href: '/expenses', icon: Receipt, tone: 'bg-emerald-50 text-emerald-700' },
      { label: 'Stock', href: '/stock', icon: Boxes, tone: 'bg-emerald-50 text-emerald-700' },
      { label: 'Cost prices', href: '/profit/cost-prices', icon: Tags, tone: 'bg-emerald-50 text-emerald-700' },
    ],
  },
];

/** The phone's More tab: every page that has no tab of its own, the account and app settings */
export default async function MorePage() {
  const auth = await getAuthState();
  const user = auth.mode === 'live' ? auth.user : null;

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <PageHeader title="More" />

      {user && (
        <Link href="/account" transitionTypes={['nav-forward']} className={`${cardClass} p-4 flex items-center gap-3 active:bg-zinc-50`}>
          <span className="w-12 h-12 rounded-full bg-zinc-900 text-white text-lg font-semibold flex items-center justify-center shrink-0">
            {displayName(user)[0].toUpperCase()}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold text-zinc-900 truncate">{displayName(user)}</span>
            <span className="block text-sm text-zinc-500">Account and password</span>
          </span>
          <ChevronRight className="w-4 h-4 text-zinc-400" />
        </Link>
      )}

      <InstallApp />

      {GROUPS.map((group) => (
        <Group key={group.title} title={group.title} items={group.items} />
      ))}
      {user?.role === 'admin' && (
        <Group title="Admin" items={[{ label: 'Users', href: '/users', icon: UserCog, tone: 'bg-violet-50 text-violet-700' }]} />
      )}

      {user && <NotificationSettings publicKey={pushPublicKey()} />}

      {user && (
        <SignOutForm>
          <button
            type="submit"
            className={`${cardClass} w-full h-12 flex items-center justify-center gap-2 text-sm font-medium text-rose-700 active:bg-zinc-50`}
          >
            <LogOut className="w-4 h-4" />
            Sign out
          </button>
        </SignOutForm>
      )}
    </div>
  );
}

function Group({ title, items }: { title: string; items: Item[] }) {
  return (
    <section>
      <h2 className="mb-1.5 px-1 text-sm font-medium text-zinc-500">{title}</h2>
      <ul className={`${cardClass} overflow-hidden divide-y divide-zinc-100`}>
        {items.map(({ label, href, icon: Icon, tone }) => (
          <li key={href}>
            <Link href={href} transitionTypes={['nav-forward']} className="h-14 px-3.5 flex items-center gap-3 hover:bg-zinc-50 active:bg-zinc-100">
              <span className={`w-9 h-9 shrink-0 rounded-lg flex items-center justify-center ${tone}`}>
                <Icon className="w-[18px] h-[18px]" />
              </span>
              <span className="flex-1 text-[15px] font-medium text-zinc-900">{label}</span>
              <ChevronRight className="w-4 h-4 text-zinc-400" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
