import React from 'react';
import type { NextRequest } from 'next/server';
import { renderToBuffer } from '@react-pdf/renderer';
import { getAuthState } from '@/lib/auth';
import { formatDate, getCurrentMonthStr, getTodayDateStr, initials, isValidMonthStr } from '@/lib/format';
import { getProfitSummary } from '@/lib/queries';
import { ProfitSummaryDocument } from '@/lib/pdf/ProfitSummaryDocument';

export const dynamic = 'force-dynamic';

/**
 * GET /profit/pdf?month=YYYY-MM
 * Month-wise profit summary as a PDF: customer by customer and sale by sale, the customer
 * returns, and the overall net profit, for the ledger currently open.
 */
export async function GET(request: NextRequest) {
  const auth = await getAuthState();
  if (auth.mode === 'signed-out' || auth.mode === 'blocked') {
    return new Response('Please sign in to download reports.', { status: 401 });
  }

  const param = request.nextUrl.searchParams.get('month');
  const thisMonth = getCurrentMonthStr();
  const month = isValidMonthStr(param) && param <= thisMonth ? param : thisMonth;

  const summary = await getProfitSummary(month);
  if (!summary) {
    return new Response('The database needs an update: run the profit migrations in the Supabase SQL Editor.', { status: 409 });
  }

  const pdf = await renderToBuffer(
    React.createElement(ProfitSummaryDocument, {
      ledgerName: auth.mode === 'live' ? initials(auth.owner) : 'Demo ledger',
      summary,
      generatedOn: formatDate(getTodayDateStr()),
    }) as Parameters<typeof renderToBuffer>[0]
  );

  return new Response(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="profit-summary-${month}.pdf"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
