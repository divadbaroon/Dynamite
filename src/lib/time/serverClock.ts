"use client"

// Client-side estimate of the server's clock.
//
// Students' laptops/phones routinely disagree with each other by seconds (or
// minutes) and Date.now() is whatever the device thinks. The session start
// time (sessions.has_launched) is written with the server's clock, so every
// countdown must be computed against the server's clock too - otherwise two
// students looking at the same session see different times.
//
// We estimate offset = serverNow - clientNow with a few NTP-style round trips
// to /api/time and keep the sample with the smallest round-trip time (the
// one least distorted by network jitter).

const SAMPLES = 5
const RESYNC_MS = 5 * 60 * 1000

let offsetMs = 0
let synced = false
let inflight: Promise<number> | null = null
let lastSyncAt = 0
const listeners = new Set<() => void>()

async function sample(): Promise<{ offset: number; rtt: number } | null> {
  try {
    const t0 = Date.now()
    const res = await fetch('/api/time', { cache: 'no-store' })
    const t1 = Date.now()
    if (!res.ok) return null
    const { now } = (await res.json()) as { now: number }
    if (typeof now !== 'number') return null
    const rtt = t1 - t0
    // Assume the server read its clock halfway through the round trip.
    return { offset: now - (t0 + rtt / 2), rtt }
  } catch {
    return null
  }
}

export function syncServerClock(force = false): Promise<number> {
  if (typeof window === 'undefined') return Promise.resolve(0)
  if (inflight) return inflight
  if (!force && synced && Date.now() - lastSyncAt < RESYNC_MS) {
    return Promise.resolve(offsetMs)
  }

  inflight = (async () => {
    let best: { offset: number; rtt: number } | null = null
    for (let i = 0; i < SAMPLES; i++) {
      const s = await sample()
      if (s && (!best || s.rtt < best.rtt)) best = s
    }
    if (best) {
      offsetMs = best.offset
      synced = true
      lastSyncAt = Date.now()
      listeners.forEach((fn) => fn())
    }
    inflight = null
    return offsetMs
  })()

  return inflight
}

/** Current time in ms according to the server's clock (best estimate). */
export function serverNow(): number {
  if (typeof window !== 'undefined' && !synced && !inflight) {
    void syncServerClock()
  }
  return Date.now() + offsetMs
}

export function isServerClockSynced(): boolean {
  return synced
}

/** Subscribe to offset changes (fires after each successful sync). */
export function onServerClockSync(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
