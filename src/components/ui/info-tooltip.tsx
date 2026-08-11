"use client"

import { Info } from "lucide-react"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"

interface InfoTooltipProps {
  text: string
  className?: string
}

// Small [i] affordance for explaining a specific piece of UI in place, without
// needing a permanent block of copy next to it. Wrap any UI element's label
// with this rather than writing a one-off tooltip each time.
export function InfoTooltip({ text, className }: InfoTooltipProps) {
  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            className={`inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground focus:outline-none focus:ring-2 focus:ring-ring ${className ?? ""}`}
            aria-label="More information"
          >
            <Info className="h-3.5 w-3.5" />
          </button>
        </TooltipTrigger>
        <TooltipContent className="max-w-xs text-left">
          {text}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
