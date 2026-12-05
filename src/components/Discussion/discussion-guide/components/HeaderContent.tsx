"use client"

import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

interface HeaderContentProps {
  task: string | null;
  scenario: string | null;
  /**
   * Live discussion: show task/scenario as one collapsible card so the
   * current discussion point stays in view. The waiting room shows them open.
   */
  collapsible?: boolean;
}

export function HeaderContent({ task, scenario, collapsible = false }: HeaderContentProps) {
  const [open, setOpen] = useState(false)
  const taskText = task || 'No task provided'
  const scenarioText = scenario || 'No scenario provided'

  if (!collapsible) {
    return (
      <div className="grid gap-3">
        <ContextBlock label="Task" body={taskText} />
        <ContextBlock label="Scenario" body={scenarioText} />
      </div>
    );
  }

  return (
    <section className="rounded-xl border border-slate-200/80 bg-slate-50/70">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-start gap-3 p-4 text-left"
      >
        <div className="min-w-0 flex-1">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Task</h3>
          <p className={cn("mt-1.5 text-sm leading-relaxed text-slate-700", !open && "line-clamp-2")}>{taskText}</p>
        </div>
        <span className="mt-0.5 flex flex-shrink-0 items-center gap-1 text-xs font-medium text-indigo-600">
          {open ? 'Hide' : 'Scenario'}
          <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} />
        </span>
      </button>
      {open && (
        <div className="border-t border-slate-200/70 px-4 pb-4 pt-3">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Scenario</h3>
          <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-slate-700">{scenarioText}</p>
        </div>
      )}
    </section>
  );
}

function ContextBlock({ label, body }: { label: string; body: string }) {
  return (
    <section className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{label}</h3>
      <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-slate-700">{body}</p>
    </section>
  );
}
