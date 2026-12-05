'use client';

import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ChevronDown, MessageSquareQuote, Sparkles } from 'lucide-react';
import type { GroupAnswerTheme, QuestionAnalytics } from '@/lib/analytics/types';
import { timeOfDay } from './dashboard-utils';

interface GroupAnswerPanelProps {
  question: QuestionAnalytics;
  totalGroups: number;
  groupColors: Record<string, string>;
  activeGroupId: string | null;
  onSelectGroup: (groupId: string, messageId?: string) => void;
}

function GroupChip({
  groupId,
  label,
  count,
  color,
  active,
  onClick,
}: {
  groupId: string;
  label: string;
  count: number;
  color: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium transition ${
        active
          ? 'border-slate-900 bg-slate-900 text-white'
          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
      }`}
      title={`Open ${label} transcript`}
      aria-pressed={active}
      data-group-id={groupId}
    >
      <span
        className="h-1.5 w-1.5 rounded-full"
        style={{ backgroundColor: active ? '#ffffff' : color }}
      />
      {label}
      {count > 1 && <span className={active ? 'text-white/70' : 'text-slate-400'}>×{count}</span>}
    </button>
  );
}

function ThemeCard({
  theme,
  rank,
  totalGroups,
  groupColors,
  activeGroupId,
  onSelectGroup,
}: {
  theme: GroupAnswerTheme;
  rank: number;
  totalGroups: number;
  groupColors: Record<string, string>;
  activeGroupId: string | null;
  onSelectGroup: (groupId: string, messageId?: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const supportPercent = Math.round(theme.shareOfGroups * 100);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 transition hover:border-slate-300">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-900 text-[11px] font-semibold text-white">
          {rank}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <p className="text-sm font-semibold leading-snug text-slate-900">{theme.label}</p>
            <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
              {theme.groupCount}/{totalGroups} groups
            </span>
          </div>

          {theme.summary && (
            <p className="mt-1 text-xs leading-relaxed text-slate-500">{theme.summary}</p>
          )}

          <div className="mt-3 flex items-center gap-2">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-slate-800 transition-[width] duration-500"
                style={{ width: `${supportPercent}%` }}
              />
            </div>
            <span className="text-[11px] tabular-nums text-slate-400">
              {theme.messageCount} statement{theme.messageCount === 1 ? '' : 's'}
            </span>
            <span
              className="text-[11px] tabular-nums text-slate-400"
              title="Average semantic similarity between statements in this cluster"
            >
              · cohesion {Math.round(theme.cohesion * 100)}%
            </span>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {theme.groups.map((group) => (
              <GroupChip
                key={group.id}
                groupId={group.id}
                label={group.label}
                count={group.messageCount}
                color={groupColors[group.id] ?? '#94a3b8'}
                active={activeGroupId === group.id}
                onClick={() => onSelectGroup(group.id)}
              />
            ))}
          </div>

          {theme.quotes.length > 0 && (
            <div className="mt-3">
              <button
                type="button"
                onClick={() => setExpanded((value) => !value)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-900"
                aria-expanded={expanded}
              >
                <MessageSquareQuote className="h-3 w-3" />
                {expanded ? 'Hide evidence' : `Show evidence (${theme.quotes.length})`}
                <ChevronDown
                  className={`h-3 w-3 transition-transform ${expanded ? 'rotate-180' : ''}`}
                />
              </button>

              {expanded && (
                <ul className="mt-2 space-y-2">
                  {theme.quotes.map((quote) => (
                    <li key={`${quote.messageId}-${quote.groupId}`}>
                      <button
                        type="button"
                        onClick={() => onSelectGroup(quote.groupId, quote.messageId)}
                        className="w-full rounded-lg border border-slate-100 bg-slate-50/60 p-2.5 text-left transition hover:border-slate-300 hover:bg-white"
                      >
                        <p className="line-clamp-3 text-xs leading-relaxed text-slate-700">
                          “{quote.text}”
                        </p>
                        <p className="mt-1 text-[10px] text-slate-400">
                          {quote.username} · {quote.groupLabel} · {timeOfDay(quote.createdAt)} ·
                          similarity {Math.round(quote.score * 100)}%
                        </p>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}


export default function GroupAnswerPanel({
  question,
  totalGroups,
  groupColors,
  activeGroupId,
  onSelectGroup,
}: GroupAnswerPanelProps) {
  return (
    <Card className="border-slate-200/80 shadow-sm">
      <CardHeader className="flex flex-row items-start justify-between space-y-0 p-5 pb-3">
        <div>
          <CardTitle className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Sparkles className="h-4 w-4 text-slate-500" />
            What the groups are saying
          </CardTitle>
          <p className="mt-1 text-xs text-slate-500">
            Statements are embedded and clustered by meaning in Chroma. Each card is one shared
            answer — the chips show which groups converged on it.
          </p>
        </div>
        <span className="shrink-0 rounded-full border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-500">
          {question.themes.length} answer{question.themes.length === 1 ? '' : 's'}
        </span>
      </CardHeader>

      <CardContent className="space-y-3 p-5 pt-0">
        {!question.started && (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-8 text-center">
            <p className="text-sm font-medium text-slate-600">This question has not started yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Answers will appear here as soon as groups begin discussing it.
            </p>
          </div>
        )}

        {question.started && question.themes.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-8 text-center">
            <p className="text-sm font-medium text-slate-600">No shared answers yet</p>
            <p className="mt-1 text-xs text-slate-500">
              {question.messages === 0
                ? 'Waiting for the first messages in this question.'
                : 'Statements are arriving, but there is not enough substance to cluster yet.'}
            </p>
          </div>
        )}

        {question.themes.map((theme, index) => (
          <ThemeCard
            key={theme.id}
            theme={theme}
            rank={index + 1}
            totalGroups={totalGroups}
            groupColors={groupColors}
            activeGroupId={activeGroupId}
            onSelectGroup={onSelectGroup}
          />
        ))}
      </CardContent>
    </Card>
  );
}
