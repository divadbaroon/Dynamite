import React from 'react';
import { PointTimerDisplayProps } from '@/types';
import { formatClock } from '@/lib/hooks/useSessionClock';
import { cn } from '@/lib/utils';

// Purely presentational: the remaining time comes from the shared session
// clock (useSessionClock), so every student in the session sees the same
// value and the point advances at the same moment for everyone.
export default function PointTimerDisplay({
  remaining,
  duration,
  currentPointIndex,
  totalPoints,
}: PointTimerDisplayProps) {
  const pct = duration > 0 ? Math.min(100, Math.max(0, (remaining / duration) * 100)) : 0;
  const tone = pct > 50 ? 'ok' : pct > 20 ? 'warn' : 'low';

  return (
    <div className="mt-3 rounded-xl border border-slate-200/80 bg-white p-3">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-slate-500">
          Time on point {currentPointIndex + 1} of {totalPoints}
        </span>
        <span
          className={cn(
            'tabular text-sm font-semibold',
            tone === 'low' ? 'text-rose-600' : tone === 'warn' ? 'text-amber-600' : 'text-slate-900'
          )}
        >
          {formatClock(remaining)}
        </span>
      </div>
      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className={cn(
            'h-full rounded-full transition-[width] duration-1000 ease-linear',
            tone === 'low' ? 'bg-rose-500' : tone === 'warn' ? 'bg-amber-400' : 'bg-indigo-500'
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
      {tone === 'low' && remaining > 0 && (
        <p className="mt-2 text-xs font-medium text-rose-600">
          {currentPointIndex + 1 < totalPoints ? 'Moving to the next point soon - wrap up.' : 'Wrapping up soon.'}
        </p>
      )}
    </div>
  );
}
