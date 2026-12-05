'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { AnalyticsApiResponse, SessionAnalytics } from '@/lib/analytics/types';

interface UseAnalyticsOptions {
  sessionId: string;
  /** ISO timestamp the time scrubber is at; analytics are cut off there. */
  until?: string | null;
  enabled?: boolean;
  /** Polling interval in ms. */
  intervalMs?: number;
}

interface UseAnalyticsReturn {
  analytics: SessionAnalytics | null;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  hint: string | null;
  lastUpdated: string | null;
  refresh: () => Promise<void>;
}

export function useAnalytics({
  sessionId,
  until = null,
  enabled = true,
  intervalMs = 20000,
}: UseAnalyticsOptions): UseAnalyticsReturn {
  const [analytics, setAnalytics] = useState<SessionAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  const analyticsRef = useRef<SessionAnalytics | null>(null);
  analyticsRef.current = analytics;

  const inFlightRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, []);

  const load = useCallback(
    async (mode: 'initial' | 'poll' | 'manual') => {
      if (!sessionId || !enabled) return;
      if (inFlightRef.current) return;

      inFlightRef.current = true;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      if (mode === 'initial') {
        if (!analyticsRef.current) setLoading(true);
      } else {
        setRefreshing(true);
      }

      try {
        const params = new URLSearchParams();
        if (until) params.set('until', until);
        const query = params.toString();

        const response = await fetch(
          `/api/analytics/${sessionId}${query ? `?${query}` : ''}`,
          { cache: 'no-store', signal: controller.signal }
        );

        const payload = (await response.json()) as AnalyticsApiResponse;

        if (!mountedRef.current) return;

        if (payload.success && payload.data) {
          setAnalytics(payload.data);
          setLastUpdated(new Date().toISOString());
          setError(null);
          setHint(null);
        } else {
          setError(payload.error ?? 'Analytics could not be computed.');
          setHint(payload.hint ?? null);
        }
      } catch (fetchError) {
        if ((fetchError as Error).name === 'AbortError') return;
        if (!mountedRef.current) return;
        setError(
          fetchError instanceof Error
            ? fetchError.message
            : 'Analytics request failed.'
        );
      } finally {
        if (mountedRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
        inFlightRef.current = false;
      }
    },
    [enabled, sessionId, until]
  );

  // Load immediately and whenever the time cursor moves.
  useEffect(() => {
    void load('initial');
  }, [load]);

  // Background polling (paused while the tab is hidden).
  useEffect(() => {
    if (!enabled || intervalMs <= 0) return;

    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      void load('poll');
    }, intervalMs);

    return () => clearInterval(interval);
  }, [enabled, intervalMs, load]);

  const refresh = useCallback(async () => {
    await load('manual');
  }, [load]);

  return { analytics, loading, refreshing, error, hint, lastUpdated, refresh };
}
