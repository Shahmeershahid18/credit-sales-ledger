import React from 'react';
import type { NextRequest } from 'next/server';
import { renderToBuffer } from '@react-pdf/renderer';
import { getAuthState } from '@/lib/auth';
import { formatDate, getCurrentMonthStr, getTodayDateStr, initials, isValidMonthStr } from '@/lib/format';
import { getFinancialReport } from '@/lib/queries';
import { FinancialPositionDocument } from '@/lib/pdf/FinancialPositionDocument';

export const dynamic = 'force-dynamic';

/**
 * GET /financial-position/pdf?month=YYYY-MM[&range=month|all]
 * The one-page business financial position report as a PDF, for the ledger currently open:
 * the year to date by default, the month alone with range=month, or since the ledger's first month with range=all.
 */
export async function GET(request: NextRequest) {
  const auth = await getAuthState();
  if (auth.mode === 'signed-out' || auth.mode === 'blocked') {
    return new Response('Please sign in to download reports.', { status: 401 });
  }

  const params = request.nextUrl.searchParams;
  const param = params.get('month');
  const thisMonth = getCurrentMonthStr();
  const month = isValidMonthStr(param) && param <= thisMonth ? param : thisMonth;
  const rangeParam = params.get('range');
  const range = rangeParam === 'month' || rangeParam === 'all' ? rangeParam : 'ytd';

  const data = await getFinancialReport(month, range);
  if (!data) {
    return new Response('The database needs an update: run the profit migrations in the Supabase SQL Editor.', { status: 409 });
  }

  const pdf = await renderToBuffer(
    React.createElement(FinancialPositionDocument, {
      ledgerName: auth.mode === 'live' ? initials(auth.owner) : 'Demo ledger',
      report: data.report,
      generatedOn: formatDate(getTodayDateStr()),
    }) as Parameters<typeof renderToBuffer>[0]
  );

  return new Response(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="financial-position-${month}${range === 'ytd' ? '' : `-${range}`}.pdf"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
