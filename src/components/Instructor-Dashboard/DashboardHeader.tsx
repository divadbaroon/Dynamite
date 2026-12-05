'use client';

import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Clock3, Database, GraduationCap, Users } from 'lucide-react';
import type { AnalyticsEngineInfo } from '@/lib/analytics/types';
import { formatClock } from '@/lib/analytics/types';
import { relativeTime } from './dashboard-utils';

interface DashboardHeaderProps {
  activeGroups: number;
  totalGroups: number;
  activeStudents: number;
  totalStudents: number;
  remainingSeconds: number;
  totalDurationSeconds: number;
  messageCount: number;
  engine: AnalyticsEngineInfo | null;
  lastSyncedAt: string | null;
}

function TimeRing({ progress }: { progress: number }) {
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(1, progress));

  return (
    <svg viewBox="0 0 64 64" className="h-16 w-16 -rotate-90">
      <circle cx="32" cy="32" r={radius} fill="none" stroke="#e2e8f0" strokeWidth="6" />
      <circle
        cx="32"
        cy="32"
        r={radius}
        fill="none"
        stroke="#0f172a"
        strokeWidth="6"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={circumference * (1 - clamped)}
        className="transition-[stroke-dashoffset] duration-700"
      />
    </svg>
  );
}

function StatusDot({ status }: { status: AnalyticsEngineInfo['vectorStore'] }) {
  const color =
    status === 'chroma-cloud'
      ? 'bg-emerald-500'
      : status === 'chroma-server'
        ? 'bg-sky-500'
        : 'bg-amber-500';
  return (
    <span className="relative flex h-2 w-2">
      <span
        className={`absolute inline-flex h-full w-full animate-ping rounded-full ${color} opacity-40`}
      />
      <span className={`relative inline-flex h-2 w-2 rounded-full ${color}`} />
    </span>
  );
}


export default function DashboardHeader({
  activeGroups,
  totalGroups,
  activeStudents,
  totalStudents,
  remainingSeconds,
  totalDurationSeconds,
  messageCount,
  engine,
  lastSyncedAt,
}: DashboardHeaderProps) {
  const participation =
    totalStudents > 0 ? Math.round((activeStudents / totalStudents) * 100) : 0;
  const elapsedRatio =
    totalDurationSeconds > 0
      ? 1 - Math.max(0, Math.min(1, remainingSeconds / totalDurationSeconds))
      : 0;

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Card className="border-slate-200/80 shadow-sm">
        <CardContent className="flex items-center justify-between p-5">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">
              <Clock3 className="h-3.5 w-3.5" /> Time left
            </p>
            <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900">
              {formatClock(remainingSeconds)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              of {formatClock(totalDurationSeconds)} · {Math.round(elapsedRatio * 100)}% elapsed
            </p>
          </div>
          <div className="relative flex items-center justify-center">
            <TimeRing progress={elapsedRatio} />
          </div>
        </CardContent>
      </Card>

      <Card className="border-slate-200/80 shadow-sm">
        <CardContent className="p-5">
          <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">
            <Users className="h-3.5 w-3.5" /> Groups engaged
          </p>
          <p className="mt-2 text-3xl font-semibold text-slate-900">
            {activeGroups}
            <span className="ml-1 text-base font-normal text-slate-400">/ {totalGroups}</span>
          </p>
          <div className="mt-3 flex flex-wrap gap-1">
            {Array.from({ length: Math.max(totalGroups, 0) }).map((_, index) => (
              <span
                key={index}
                className={`h-1.5 w-5 rounded-full ${
                  index < activeGroups ? 'bg-slate-800' : 'bg-slate-200'
                }`}
              />
            ))}
            {totalGroups === 0 && (
              <span className="text-xs text-slate-400">No groups created yet</span>
            )}
          </div>
          <p className="mt-2 text-xs text-slate-500">{messageCount} messages captured</p>
        </CardContent>
      </Card>

      <Card className="border-slate-200/80 shadow-sm">
        <CardContent className="p-5">
          <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">
            <GraduationCap className="h-3.5 w-3.5" /> Students engaged
          </p>
          <p className="mt-2 text-3xl font-semibold text-slate-900">
            {activeStudents}
            <span className="ml-1 text-base font-normal text-slate-400">/ {totalStudents}</span>
          </p>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full rounded-full bg-slate-800 transition-[width] duration-700"
              style={{ width: `${participation}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-slate-500">
            {participation}% of participants have spoken
          </p>
        </CardContent>
      </Card>

      <Card className="border-slate-200/80 shadow-sm">
        <CardContent className="p-5">
          <div className="flex items-center justify-between">
            <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">
              <Database className="h-3.5 w-3.5" /> Vector index
            </p>
            <StatusDot status={engine?.vectorStore ?? 'unavailable'} />
          </div>
          <p className="mt-2 text-3xl font-semibold text-slate-900">
            {engine?.indexedMessages ?? 0}
            <span className="ml-1 text-base font-normal text-slate-400">statements</span>
          </p>
          <p className="mt-1 truncate text-xs text-slate-500" title={engine?.vectorStoreTarget}>
            {engine?.vectorStore === 'unavailable'
              ? 'Chroma unavailable'
              : engine?.vectorStoreTarget ?? 'Connecting…'}
          </p>
          <p className="mt-2 text-xs text-slate-400">
            {(engine?.pendingMessages ?? 0) > 0
              ? `${engine?.pendingMessages ?? 0} pending · `
              : ''}
            synced {relativeTime(lastSyncedAt)}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
