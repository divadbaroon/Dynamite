'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getDiscussionById } from '@/lib/actions/discussion';
import { fetchGroupsBySession } from '@/lib/actions/groups';
import { fetchSessionMessages } from '@/lib/actions/message';
import { fetchUsersBySession } from '@/lib/actions/user';
import type { Discussion, Message } from '@/types';

export interface MonitorGroup {
  id: string;
  number: number | null;
  users_list: string[] | null;
  session_id?: string | null;
}

export interface MonitorUser {
  id: string;
  username: string | null;
}

interface UseMonitorDataOptions {
  sessionId: string;
  intervalMs?: number;
}

interface UseMonitorDataReturn {
  discussion: Discussion | null;
  groups: MonitorGroup[];
  messages: Message[];
  users: MonitorUser[];
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  lastSyncedAt: string | null;
  refetch: () => Promise<void>;
}

/**
 * Loads the raw discussion data the monitor needs (session, groups, messages,
 * participants) and refreshes it on a slow poll.
 *
 * Analytics are computed separately by `useAnalytics`; this hook deliberately
 * does *no* derived calculations so the two concerns stay independent.
 */
export function useMonitorData({
  sessionId,
  intervalMs = 15000,
}: UseMonitorDataOptions): UseMonitorDataReturn {
  const [discussion, setDiscussion] = useState<Discussion | null>(null);
  const [groups, setGroups] = useState<MonitorGroup[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [users, setUsers] = useState<MonitorUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const inFlightRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const load = useCallback(
    async (mode: 'initial' | 'poll' | 'manual') => {
      if (!sessionId || inFlightRef.current) return;
      inFlightRef.current = true;

      if (mode === 'initial') setLoading(true);
      else setRefreshing(true);

      try {
        const [discussionResult, groupsResult, messagesResult, usersResult] =
          await Promise.all([
            getDiscussionById(sessionId),
            fetchGroupsBySession(sessionId),
            fetchSessionMessages(sessionId),
            fetchUsersBySession(sessionId),
          ]);

        if (!mountedRef.current) return;

        if (discussionResult.error || !discussionResult.discussion) {
          setError(
            discussionResult.error instanceof Error
              ? discussionResult.error.message
              : 'Discussion could not be loaded.'
          );
          return;
        }

        setDiscussion(discussionResult.discussion as Discussion);
        setGroups((groupsResult.data ?? []) as MonitorGroup[]);
        setMessages(((messagesResult.data ?? []) as unknown) as Message[]);
        setUsers((usersResult.data ?? []) as MonitorUser[]);
        setError(null);
        setLastSyncedAt(new Date().toISOString());
      } catch (loadError) {
        if (!mountedRef.current) return;
        setError(
          loadError instanceof Error ? loadError.message : 'Failed to load discussion data.'
        );
      } finally {
        inFlightRef.current = false;
        if (mountedRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [sessionId]
  );

  useEffect(() => {
    void load('initial');
  }, [load]);

  useEffect(() => {
    if (intervalMs <= 0) return;
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      void load('poll');
    }, intervalMs);
    return () => clearInterval(interval);
  }, [intervalMs, load]);

  const refetch = useCallback(async () => {
    await load('manual');
  }, [load]);

  return {
    discussion,
    groups,
    messages,
    users,
    loading,
    refreshing,
    error,
    lastSyncedAt,
    refetch,
  };
}
