import React from 'react';
import type { NextRequest } from 'next/server';
import { renderToBuffer } from '@react-pdf/renderer';
import { getAuthState } from '@/lib/auth';
import { formatDate, getCurrentMonthStr, getTodayDateStr, initials, isValidMonthStr } from '@/lib/format';
import { getPaymentUtilization } from '@/lib/queries';
import { PaymentUtilizationDocument } from '@/lib/pdf/PaymentUtilizationDocument';

export const dynamic = 'force-dynamic';

/**
 * GET /payment-utilization/pdf?month=YYYY-MM
 * The payment utilization summary as a PDF, for the ledger currently open.
 */
export async function GET(request: NextRequest) {
  const auth = await getAuthState();
  if (auth.mode === 'signed-out' || auth.mode === 'blocked') {
    return new Response('Please sign in to download reports.', { status: 401 });
  }

  const param = request.nextUrl.searchParams.get('month');
  const thisMonth = getCurrentMonthStr();
  const month = isValidMonthStr(param) && param <= thisMonth ? param : thisMonth;
  const { data } = await getPaymentUtilization(month);

  const pdf = await renderToBuffer(
    React.createElement(PaymentUtilizationDocument, {
      ledgerName: auth.mode === 'live' ? initials(auth.owner) : 'Demo ledger',
      data,
      generatedOn: formatDate(getTodayDateStr()),
    }) as Parameters<typeof renderToBuffer>[0]
  );

  return new Response(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="payment-utilization-${month}.pdf"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
