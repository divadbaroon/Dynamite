"use client"

import { Clock } from "lucide-react"
import { formatClock, type SessionClock } from "@/lib/hooks/useSessionClock"
import { cn } from "@/lib/utils"

interface SessionHeaderProps {
  title: string
  status: 'draft' | 'active' | 'completed'
  clock: SessionClock
  totalPoints: number
}

// Sticky top bar for the live discussion: session title, where the group is
// in the schedule, and the shared (server-synced) countdown.
export default function SessionHeader({ title, status, clock, totalPoints }: SessionHeaderProps) {
  const ended = clock.isTimeUp || status === 'completed'
  const live = clock.isLaunched && !ended
  const progress = clock.totalDuration > 0
    ? Math.min(100, Math.max(0, ((clock.totalDuration - clock.totalRemaining) / clock.totalDuration) * 100))
    : 0
  const lowTime = live && clock.totalRemaining <= 60

  return (
    <header className="student-panel relative overflow-hidden px-4 py-3 sm:px-5">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <StatusPill live={live} ended={ended} />
            {totalPoints > 0 && clock.isLaunched && !ended && (
              <span className="text-xs font-medium text-slate-500">
                Point {clock.pointIndex + 1} of {totalPoints}
              </span>
            )}
          </div>
          <h1 className="mt-1 truncate text-base font-semibold text-slate-900 sm:text-lg" title={title}>
            {title || 'Group discussion'}
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <div
            className={cn(
              "flex items-center gap-2 rounded-xl border px-3 py-1.5",
              lowTime ? "border-rose-200 bg-rose-50 text-rose-700" : "border-slate-200 bg-slate-50 text-slate-900"
            )}
            aria-live="off"
          >
            <Clock className={cn("h-4 w-4", lowTime ? "text-rose-500" : "text-slate-400")} />
            <div className="leading-none">
              <div className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
                {ended ? 'Session' : 'Time left'}
              </div>
              <div className="tabular mt-0.5 text-xl font-semibold">
                {ended ? 'Ended' : formatClock(clock.totalRemaining)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Session progress */}
      <div className="absolute inset-x-0 bottom-0 h-[3px] bg-slate-100">
        <div
          className={cn(
            "h-full transition-[width] duration-1000 ease-linear",
            ended ? "bg-slate-300" : lowTime ? "bg-rose-500" : "bg-indigo-500"
          )}
          style={{ width: `${progress}%` }}
        />
      </div>
    </header>
  )
}

function StatusPill({ live, ended }: { live: boolean; ended: boolean }) {
  if (ended) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
        <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
        Ended
      </span>
    )
  }
  if (live) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-700 ring-1 ring-inset ring-emerald-200">
        <span className="relative flex h-1.5 w-1.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
          <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
        </span>
        Live
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-amber-700 ring-1 ring-inset ring-amber-200">
      <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
      Starting
    </span>
  )
}
