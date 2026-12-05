'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Database, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import type { Discussion, MonitorClientProps } from '@/types';
import { useTimeFilter } from './InstructorDashboardWrapper';
import { useMonitorData } from '@/lib/hooks/instructor-dashboard/useMonitorData';
import { useAnalytics } from '@/lib/hooks/instructor-dashboard/useAnalytics';
import DashboardHeader from './DashboardHeader';
import QuestionWorkspace from './QuestionWorkspace';
import { relativeTime } from './dashboard-utils';

interface InstructorDashboardProps extends MonitorClientProps {
  updateTimeRemaining?: (discussion: Discussion) => void;
}

const UNTIL_BUCKET_MS = 10000;
const ANALYTICS_POLL_MS = 20000;

function SetupNotice({
  message,
  hint,
}: {
  message: string;
  hint: string | null;
}) {
  return (
    <Card className="border-amber-200 bg-amber-50/70 shadow-sm">
      <CardContent className="flex items-start gap-3 p-4">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
          <Database className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-amber-900">
            Vector store not reachable
          </p>
          <p className="mt-1 break-words text-xs leading-relaxed text-amber-800">{message}</p>
          {hint && (
            <p className="mt-1 break-words text-xs leading-relaxed text-amber-700">{hint}</p>
          )}
          <div className="mt-2 rounded-md bg-slate-900 px-3 py-2 font-mono text-[11px] text-slate-100">
            npm run chroma:up
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function LoadingSkeleton() {
  return (
    <div className="mx-auto max-w-[1440px] space-y-4 px-6 py-8">
      <div className="h-8 w-56 animate-pulse rounded bg-slate-200" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="h-32 animate-pulse rounded-xl bg-slate-200/70" />
        ))}
      </div>
      <div className="h-10 w-full animate-pulse rounded-xl bg-slate-200/70" />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="h-96 animate-pulse rounded-xl bg-slate-200/70 xl:col-span-8" />
        <div className="h-96 animate-pulse rounded-xl bg-slate-200/70 xl:col-span-4" />
      </div>
    </div>
  );
}


export default function InstructorDashboard({
  sessionId,
  updateTimeRemaining,
}: InstructorDashboardProps) {
  const { timeFilter, timeRemaining, discussionDuration } = useTimeFilter();

  const {
    discussion,
    groups,
    messages,
    users,
    loading: monitorLoading,
    refreshing: monitorRefreshing,
    error: monitorError,
    lastSyncedAt,
    refetch,
  } = useMonitorData({ sessionId });

  const sessionStartMs = discussion?.has_launched
    ? new Date(discussion.has_launched).getTime()
    : null;

  const durationSeconds = useMemo(() => {
    const points = discussion?.discussion_points ?? [];
    const total = points.reduce((sum, point) => sum + (Number(point.duration) || 0), 0);
    if (total > 0) return total;
    if (discussion?.time_left && discussion.time_left > 0) return discussion.time_left;
    return discussionDuration > 0 ? discussionDuration : 600;
  }, [discussion?.discussion_points, discussion?.time_left, discussionDuration]);

  // Bucket the scrubber timestamp so a live session does not hammer the API
  // once per second while the progress bar ticks forward.
  const rawUntil = useMemo(() => {
    if (sessionStartMs === null || !Number.isFinite(sessionStartMs)) return null;
    const timestamp =
      sessionStartMs +
      durationSeconds * 1000 * (Math.max(0, Math.min(100, timeFilter)) / 100);
    return new Date(
      Math.floor(timestamp / UNTIL_BUCKET_MS) * UNTIL_BUCKET_MS
    ).toISOString();
  }, [sessionStartMs, durationSeconds, timeFilter]);

  const [until, setUntil] = useState<string | null>(rawUntil);
  useEffect(() => {
    const timeout = setTimeout(() => setUntil(rawUntil), 400);
    return () => clearTimeout(timeout);
  }, [rawUntil]);

  const {
    analytics,
    loading: analyticsLoading,
    refreshing: analyticsRefreshing,
    error: analyticsError,
    hint,
    refresh,
  } = useAnalytics({ sessionId, until, intervalMs: ANALYTICS_POLL_MS });

  // Tell the time scrubber wrapper when the discussion launched.
  const updateTimeRemainingRef = useRef(updateTimeRemaining);
  updateTimeRemainingRef.current = updateTimeRemaining;
  const launchKey = `${discussion?.id ?? ''}:${discussion?.has_launched ?? ''}`;

  useEffect(() => {
    if (discussion?.has_launched && updateTimeRemainingRef.current) {
      updateTimeRemainingRef.current(discussion);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [launchKey]);

  const questions = analytics?.questions ?? [];
  const liveIndex = analytics?.currentQuestionIndex ?? 0;

  // `null` means "follow the live question"; a number pins a question.
  const [pinnedIndex, setPinnedIndex] = useState<number | null>(null);
  const activeIndex = Math.min(
    Math.max(0, pinnedIndex ?? liveIndex),
    Math.max(0, questions.length - 1)
  );
  const activeQuestion = questions[activeIndex] ?? null;

  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [activeMessageId, setActiveMessageId] = useState<string | null>(null);

  useEffect(() => {
    setActiveMessageId(null);
  }, [activeIndex]);

  const handleSelectGroup = useCallback(
    (groupId: string | null, messageId?: string) => {
      setSelectedGroupId(groupId);
      setActiveMessageId(messageId ?? null);
    },
    []
  );

  const handleRefresh = useCallback(async () => {
    await Promise.all([refetch(), refresh()]);
  }, [refetch, refresh]);

  const visibleMessages = useMemo(() => {
    if (!until) return messages;
    const cutoff = new Date(until).getTime();
    if (!Number.isFinite(cutoff)) return messages;
    return messages.filter((message) => {
      const createdAt = new Date(message.created_at).getTime();
      return !Number.isFinite(createdAt) || createdAt <= cutoff;
    });
  }, [messages, until]);

  const groupSummaries = analytics?.groups ?? [];
  const totalGroups = groupSummaries.length || groups.length;
  const activeGroups = groupSummaries.filter((group) => group.messages > 0).length;
  const activeStudents = new Set(visibleMessages.map((message) => message.username)).size;
  const totalStudents = users.length || analytics?.totals.students || activeStudents || 0;
  const remainingSeconds = discussion?.has_launched
    ? Math.max(0, timeRemaining)
    : durationSeconds;
  const isRefreshing = monitorRefreshing || analyticsRefreshing;

  if (monitorLoading && !discussion) return <LoadingSkeleton />;

  if (monitorError && !discussion) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-16">
        <Card className="border-red-200 bg-red-50/70">
          <CardContent className="p-6">
            <p className="text-sm font-semibold text-red-900">Could not load this discussion</p>
            <p className="mt-1 break-words text-xs text-red-700">{monitorError}</p>
            <Button variant="outline" size="sm" className="mt-4" onClick={handleRefresh}>
              <RefreshCw className="h-3.5 w-3.5" /> Try again
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!discussion) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-16 text-center text-sm text-slate-500">
        No discussion data available for this session.
      </div>
    );
  }

  const tabItems =
    questions.length > 0
      ? questions.map((question) => ({
          index: question.index,
          content: question.content,
          messages: question.messages,
          started: question.started,
        }))
      : (discussion.discussion_points ?? []).map((point, index) => ({
          index,
          content: point.content,
          messages: 0,
          started: index === 0,
        }));

  const setupRequired = Boolean(analyticsError && !analytics);

  return (
    <div className="min-h-screen bg-slate-50/60 pb-28">
      <div className="mx-auto max-w-[1440px] space-y-5 px-4 py-6 sm:px-6">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
                Discussion Monitor
              </h1>
              {discussion.has_launched && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-200">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                  Live
                </span>
              )}
            </div>
            <p className="mt-0.5 text-sm text-slate-500">{discussion.title}</p>
            <p className="mt-1 text-[11px] text-slate-400">
              Chroma vectors ({analytics?.engine.embeddingModel ?? 'text-embedding-3-small'}) ·
              answers clustered by meaning · perspectives matched to ethical anchors
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden text-[11px] text-slate-400 sm:block">
              analysis {relativeTime(analytics?.generatedAt ?? lastSyncedAt)}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="border-slate-300"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              {isRefreshing ? 'Refreshing' : 'Refresh'}
            </Button>
          </div>
        </header>

        <DashboardHeader
          activeGroups={activeGroups}
          totalGroups={totalGroups}
          activeStudents={activeStudents}
          totalStudents={totalStudents}
          remainingSeconds={remainingSeconds}
          totalDurationSeconds={durationSeconds}
          messageCount={analytics?.totals.messages ?? visibleMessages.length}
          engine={analytics?.engine ?? null}
          lastSyncedAt={analytics?.generatedAt ?? lastSyncedAt}
        />


        {setupRequired && (
          <SetupNotice message={analyticsError ?? 'Chroma could not be reached.'} hint={hint} />
        )}

        {!setupRequired && analyticsError && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div className="min-w-0">
              <p className="text-xs font-medium text-amber-900">
                Showing the last successful analysis
              </p>
              <p className="mt-0.5 break-words text-[11px] text-amber-700">{analyticsError}</p>
            </div>
          </div>
        )}

        {!setupRequired && analytics?.engine.warning && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <p className="break-words text-[11px] leading-relaxed text-amber-800">
              {analytics.engine.warning}
            </p>
          </div>
        )}

        {monitorError && discussion && (
          <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
            <p className="break-words text-[11px] text-slate-500">
              Live message refresh failed: {monitorError}
            </p>
          </div>
        )}

        <nav className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm">
          {tabItems.map((item) => {
            const isActive = item.index === activeIndex;
            const isLive = item.index === liveIndex;

            return (
              <button
                key={item.index}
                type="button"
                onClick={() => setPinnedIndex(item.index)}
                className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition ${
                  isActive
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
                title={item.content}
              >
                <span>Q{item.index + 1}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                    isActive ? 'bg-white/15 text-white' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {item.messages}
                </span>
                {isLive && (
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isActive ? 'bg-emerald-300' : 'bg-emerald-500'
                    }`}
                    title="Live question"
                  />
                )}
              </button>
            );
          })}

          {pinnedIndex !== null && (
            <button
              type="button"
              onClick={() => setPinnedIndex(null)}
              className="ml-auto rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              Back to live
            </button>
          )}
        </nav>

        {activeQuestion ? (
          <QuestionWorkspace
            question={activeQuestion}
            groups={groupSummaries}
            messages={messages}
            until={until}
            liveQuestionIndex={liveIndex}
            activeGroupId={selectedGroupId}
            activeMessageId={activeMessageId}
            onSelectGroup={handleSelectGroup}
          />
        ) : (
          <Card className="border-slate-200/80 shadow-sm">
            <CardContent className="p-10 text-center">
              <p className="text-sm font-medium text-slate-600">
                {analyticsLoading || !analytics
                  ? 'Building the first vector index…'
                  : 'This discussion has no questions yet.'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {analyticsLoading || !analytics
                  ? 'Messages are being embedded and stored in Chroma. This usually takes a few seconds.'
                  : 'Add discussion points to the session to start monitoring.'}
              </p>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

