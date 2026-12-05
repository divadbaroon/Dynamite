"use client"

import { useEffect, useMemo, useState } from 'react'
import type { Discussion } from '@/types'
import { onServerClockSync, serverNow, syncServerClock } from '@/lib/time/serverClock'

export interface SessionClock {
  /** The instructor has started the session (has_launched is set). */
  isLaunched: boolean
  /** Server clock has been calibrated at least once. */
  isSynced: boolean
  /** Whole seconds left in the session. */
  totalRemaining: number
  totalDuration: number
  /** Which discussion point the schedule is on right now. */
  pointIndex: number
  pointRemaining: number
  pointDuration: number
  isTimeUp: boolean
}

// Single source of truth for every countdown on the student side.
//
// Nothing here counts down locally - every value is recomputed from
// (server clock now) - (sessions.has_launched), so all clients derive the
// same numbers. Ticks are scheduled on the session's own second boundaries
// (launch + N seconds), which makes every screen flip digits at the same
// instant instead of whenever each page happened to load.
export function useSessionClock(discussion: Discussion | null): SessionClock {
  const launchMs = discussion?.has_launched ? new Date(discussion.has_launched).getTime() : null
  const totalDurationSec = discussion?.time_left ?? 600

  const schedule = useMemo(() => {
    const points = discussion?.discussion_points ?? []
    const fallback = points.length ? Math.ceil(totalDurationSec / points.length) : totalDurationSec
    let start = 0
    return points.map((p) => {
      const duration = Number(p.duration) > 0 ? Number(p.duration) : fallback
      const entry = { start, duration }
      start += duration
      return entry
    })
  }, [discussion?.discussion_points, totalDurationSec])

  const [now, setNow] = useState(() => serverNow())
  const [isSynced, setIsSynced] = useState(false)

  // Calibrate against the server and re-render whenever the offset changes.
  useEffect(() => {
    const off = onServerClockSync(() => {
      setIsSynced(true)
      setNow(serverNow())
    })
    syncServerClock().then(() => {
      setIsSynced(true)
      setNow(serverNow())
    })
    // Tab was asleep / laptop lid closed: timers get throttled and system
    // clocks can jump, so recalibrate when the page becomes visible again.
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void syncServerClock(true)
        setNow(serverNow())
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    const resync = setInterval(() => void syncServerClock(true), 5 * 60 * 1000)
    return () => {
      off()
      document.removeEventListener('visibilitychange', onVisible)
      clearInterval(resync)
    }
  }, [])

  // Tick exactly on the session's second boundaries.
  useEffect(() => {
    if (launchMs === null || !Number.isFinite(launchMs)) return
    let timeout: ReturnType<typeof setTimeout>
    const tick = () => {
      const t = serverNow()
      setNow(t)
      const elapsed = t - launchMs
      const msToNextBoundary = 1000 - (((elapsed % 1000) + 1000) % 1000)
      timeout = setTimeout(tick, msToNextBoundary + 5)
    }
    tick()
    return () => clearTimeout(timeout)
  }, [launchMs])

  if (launchMs === null || !Number.isFinite(launchMs)) {
    return {
      isLaunched: false,
      isSynced,
      totalRemaining: totalDurationSec,
      totalDuration: totalDurationSec,
      pointIndex: discussion?.current_point ?? 0,
      pointRemaining: schedule[discussion?.current_point ?? 0]?.duration ?? 0,
      pointDuration: schedule[discussion?.current_point ?? 0]?.duration ?? 0,
      isTimeUp: false,
    }
  }

  const elapsedMs = Math.max(0, now - launchMs)
  // ceil so the display reads 10:00 at launch and hits 0:00 exactly at the end.
  const totalRemaining = Math.max(0, Math.ceil((totalDurationSec * 1000 - elapsedMs) / 1000))

  let pointIndex = 0
  for (let i = 0; i < schedule.length; i++) {
    if (elapsedMs >= schedule[i].start * 1000) pointIndex = i
  }
  const current = schedule[pointIndex] ?? { start: 0, duration: totalDurationSec }
  const pointEndMs = Math.min(
    (current.start + current.duration) * 1000,
    totalDurationSec * 1000
  )
  const pointRemaining = Math.max(0, Math.ceil((pointEndMs - elapsedMs) / 1000))

  return {
    isLaunched: true,
    isSynced,
    totalRemaining,
    totalDuration: totalDurationSec,
    pointIndex,
    pointRemaining,
    pointDuration: current.duration,
    isTimeUp: totalRemaining <= 0,
  }
}

export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  const mins = Math.floor(s / 60)
  const secs = s % 60
  return `${mins}:${secs.toString().padStart(2, '0')}`
}
