import { NextResponse } from 'next/server';
import { getSessionAnalytics } from '@/lib/analytics/engine';
import { ChromaUnavailableError } from '@/lib/analytics/chroma';
import type { AnalyticsApiResponse } from '@/lib/analytics/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function parseUntil(value: string | null): string | null {
  if (!value) return null;
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return null;
  return new Date(timestamp).toISOString();
}

export async function GET(
  request: Request,
  context: { params: Promise<{ sessionId: string }> }
) {
  const { sessionId } = await context.params;
  const url = new URL(request.url);
  const until = parseUntil(url.searchParams.get('until'));

  try {
    const data = await getSessionAnalytics(sessionId, { until });
    const body: AnalyticsApiResponse = { success: true, data };

    return NextResponse.json(body, {
      headers: {
        'Cache-Control': 'no-store, max-age=0',
        'Server-Timing': `analytics;dur=${data.engine.durationsMs.total}`,
      },
    });
  } catch (error) {
    console.error('[api/analytics] Failed to compute analytics:', error);

    const isVectorStoreError = error instanceof ChromaUnavailableError;
    const message = error instanceof Error ? error.message : String(error);
    const body: AnalyticsApiResponse = {
      success: false,
      error: message,
      hint: isVectorStoreError ? error.hint : undefined,
    };

    return NextResponse.json(body, {
      status: isVectorStoreError ? 503 : 500,
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    });
  }
}
