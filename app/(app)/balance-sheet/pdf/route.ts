import React from 'react';
import type { NextRequest } from 'next/server';
import { renderToBuffer } from '@react-pdf/renderer';
import { getAuthState } from '@/lib/auth';
import { formatDate, getTodayDateStr, initials } from '@/lib/format';
import { parseReportParams } from '@/lib/report-params';
import { balanceSheetPeriod } from '@/lib/balance-sheet';
import { getBalanceSheet } from '@/lib/queries';
import { BalanceSheetDocument } from '@/lib/pdf/BalanceSheetDocument';

export const dynamic = 'force-dynamic';

/**
 * GET /balance-sheet/pdf?month=YYYY-MM or ?year=YYYY
 * Assets, liabilities and capital at the end of the month or year, as the page shows them.
 */
export async function GET(request: NextRequest) {
  const auth = await getAuthState();
  if (auth.mode === 'signed-out' || auth.mode === 'blocked') {
    return new Response('Please sign in to download reports.', { status: 401 });
  }

  const q = request.nextUrl.searchParams;
  const period = balanceSheetPeriod(parseReportParams({ month: q.get('month') ?? undefined, year: q.get('year') ?? undefined }));
  const sheet = await getBalanceSheet(period);

  const pdf = await renderToBuffer(
    React.createElement(BalanceSheetDocument, {
      ledgerName: auth.mode === 'live' ? initials(auth.owner) : 'Demo ledger',
      sheet,
      generatedOn: formatDate(getTodayDateStr()),
    }) as Parameters<typeof renderToBuffer>[0]
  );

  return new Response(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="balance-sheet-${period.yearly ? period.year : period.month}.pdf"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
