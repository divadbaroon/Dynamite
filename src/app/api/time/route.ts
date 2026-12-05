import { NextResponse } from 'next/server'

// Authoritative "now" for every client's session clock. Session start
// (sessions.has_launched) is stamped with this same server clock, so a client
// that knows its offset from here can compute exactly the same remaining time
// as every other client, regardless of how wrong its own system clock is.
export const dynamic = 'force-dynamic'

export async function GET() {
  return NextResponse.json(
    { now: Date.now() },
    { headers: { 'Cache-Control': 'no-store, max-age=0' } }
  )
}
