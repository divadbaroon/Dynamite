"use client"

import { useEffect, useState } from "react"
import { Info, X, Mic, MessageSquare, ListChecks } from "lucide-react"
import { Button } from "@/components/ui/button"

interface StudentViewInfoBannerProps {
  discussionId: string
  groupId: string
}

// One-time (per discussion+group) walkthrough of how this page works, shown
// above the chat/discussion-guide layout. Separate from the join-time consent
// form - that covers privacy/data collection, this covers actual UI usage
// (mic vs. typing, auto-generated key points) so students aren't guessing
// what the interface does the first time they see it.
export default function StudentViewInfoBanner({ discussionId, groupId }: StudentViewInfoBannerProps) {
  const storageKey = `dynamite-student-view-info-dismissed:${discussionId}:${groupId}`
  const [dismissed, setDismissed] = useState(true)

  useEffect(() => {
    try {
      setDismissed(window.localStorage.getItem(storageKey) === "true")
    } catch {
      // localStorage unavailable (private browsing, etc.) - just show it
      // every time rather than blocking the page.
      setDismissed(false)
    }
  }, [storageKey])

  const handleDismiss = () => {
    setDismissed(true)
    try {
      window.localStorage.setItem(storageKey, "true")
    } catch {
      // Non-fatal - worst case it reappears next load.
    }
  }

  if (dismissed) return null

  return (
    <div className="student-panel flex-shrink-0 px-4 py-3">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Info className="h-4 w-4 text-indigo-500" />
            How this page works
          </p>
          <ul className="mt-2 grid gap-2 text-xs text-slate-600 md:grid-cols-3">
            <li className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2">
              <Mic className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-indigo-500" />
              <span>Click the mic to start/stop - while it&apos;s on, your speech is automatically transcribed into the chat.</span>
            </li>
            <li className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2">
              <MessageSquare className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-indigo-500" />
              <span>You can also just type in the chat instead of talking, at any time.</span>
            </li>
            <li className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2">
              <ListChecks className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-indigo-500" />
              <span>The Discussion Guide fills in key points automatically as your group talks - nothing to fill in by hand.</span>
            </li>
          </ul>
        </div>
        <Button variant="ghost" size="icon" className="h-7 w-7 flex-shrink-0 text-slate-400 hover:text-slate-700" onClick={handleDismiss} aria-label="Dismiss">
          <X className="h-4 w-4" />
        </Button>
      </div>
    </div>
  )
}
