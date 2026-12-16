import React from 'react';
import type { NextRequest } from 'next/server';
import { renderToBuffer } from '@react-pdf/renderer';
import { getAuthState } from '@/lib/auth';
import { formatDate, getTodayDateStr, initials, isValidMonthStr } from '@/lib/format';
import { getStockCount } from '@/lib/queries';
import { StockSheetDocument } from '@/lib/pdf/StockSheetDocument';

export const dynamic = 'force-dynamic';

/** GET /stock/YYYY-MM/pdf: the saved count as a Stock Taking & Evaluation sheet */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ month: string }> }) {
  const auth = await getAuthState();
  if (auth.mode === 'signed-out' || auth.mode === 'blocked') {
    return new Response('Please sign in to download reports.', { status: 401 });
  }

  const { month } = await params;
  const count = isValidMonthStr(month) ? await getStockCount(month) : null;
  if (!count) return new Response('No stock is saved for this month.', { status: 404 });

  const pdf = await renderToBuffer(
    React.createElement(StockSheetDocument, {
      ledgerName: auth.mode === 'live' ? initials(auth.owner) : 'Demo ledger',
      count,
      generatedOn: formatDate(getTodayDateStr()),
    }) as Parameters<typeof renderToBuffer>[0]
  );

  return new Response(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="stock-taking-${month}.pdf"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
