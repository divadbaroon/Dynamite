'use client';

import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Scale } from 'lucide-react';
import { ETHICAL_FRAMEWORKS, type QuestionAnalytics } from '@/lib/analytics/types';
import { findDistinctiveGroup } from './dashboard-utils';

interface EthicsPanelProps {
  question: QuestionAnalytics;
  activeGroupId: string | null;
  onSelectGroup: (groupId: string) => void;
}

function hexToRgba(hex: string, alpha: number): string {
  const normalized = hex.replace('#', '');
  const value =
    normalized.length === 3
      ? normalized
          .split('')
          .map((char) => char + char)
          .join('')
      : normalized;
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function CohortBar({ question }: { question: QuestionAnalytics }) {
  const classified = question.frameworks.reduce((sum, item) => sum + item.count, 0);

  if (classified === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-6 text-center">
        <p className="text-sm font-medium text-slate-600">No ethical framing detected yet</p>
        <p className="mt-1 text-xs text-slate-500">
          Statements need explicit moral reasoning (rights, fairness, consequences, character,
          care) to be matched to a framework.
        </p>
      </div>
    );
  }

  return (
    <div>
      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
        {question.frameworks
          .filter((framework) => framework.count > 0)
          .map((framework) => (
            <div
              key={framework.key}
              style={{
                width: `${framework.share * 100}%`,
                backgroundColor: framework.color,
              }}
              title={`${framework.label}: ${framework.count} statements (${Math.round(
                framework.share * 100
              )}%)`}
            />
          ))}
      </div>

      <ul className="mt-4 grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
        {ETHICAL_FRAMEWORKS.map((definition) => {
          const entry = question.frameworks.find((item) => item.key === definition.key);
          const count = entry?.count ?? 0;
          const share = entry?.share ?? 0;
          return (
            <li key={definition.key} className="flex items-start gap-2">
              <span
                className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: definition.color }}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <p
                    className={`truncate text-xs ${
                      count > 0 ? 'font-medium text-slate-700' : 'text-slate-400'
                    }`}
                  >
                    {definition.label}
                  </p>
                  <span className="shrink-0 text-[11px] tabular-nums text-slate-400">
                    {count > 0 ? `${Math.round(share * 100)}%` : '—'}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[10px] leading-snug text-slate-400">
                  {definition.principle}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function GroupFrameworkMatrix({
  question,
  activeGroupId,
  onSelectGroup,
}: EthicsPanelProps) {
  const profiles = question.groupProfiles;
  if (profiles.length === 0) return null;

  const maxCell = Math.max(
    1,
    ...profiles.flatMap((profile) =>
      ETHICAL_FRAMEWORKS.map((framework) => profile.byFramework[framework.key] ?? 0)
    )
  );

  return (
    <div className="mt-5">
      <div className="flex items-baseline justify-between">
        <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
          Group × framework
        </p>
        <p className="text-[10px] text-slate-400">click a cell to read that group</p>
      </div>

      <div className="mt-2 overflow-x-auto">
        <table className="w-full border-separate border-spacing-1">
          <thead>
            <tr>
              <th className="w-16" />
              {ETHICAL_FRAMEWORKS.map((framework) => (
                <th
                  key={framework.key}
                  title={framework.label}
                  className="text-center text-[10px] font-medium text-slate-500"
                >
                  {framework.short}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {profiles.map((profile) => (
              <tr key={profile.groupId}>
                <td className="pr-1">
                  <button
                    type="button"
                    onClick={() => onSelectGroup(profile.groupId)}
                    className={`flex w-full items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-[11px] transition ${
                      activeGroupId === profile.groupId
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                    title={`Open ${profile.groupLabel}`}
                  >
                    <span
                      className="h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: profile.color }}
                    />
                    <span className="truncate">{profile.groupLabel}</span>
                  </button>
                </td>

                {ETHICAL_FRAMEWORKS.map((framework) => {
                  const count = profile.byFramework[framework.key] ?? 0;
                  const intensity = count / maxCell;
                  const isActive = activeGroupId === profile.groupId;

                  return (
                    <td key={framework.key}>
                      <button
                        type="button"
                        onClick={() => onSelectGroup(profile.groupId)}
                        className={`h-7 w-full rounded-md text-[11px] font-medium tabular-nums transition ${
                          count === 0 ? 'text-slate-300' : ''
                        } ${isActive ? 'ring-2 ring-slate-900/20' : ''}`}
                        style={{
                          backgroundColor:
                            count === 0
                              ? '#f8fafc'
                              : hexToRgba(framework.color, 0.14 + intensity * 0.72),
                          color: intensity > 0.55 ? '#ffffff' : '#334155',
                        }}
                        title={`${profile.groupLabel} · ${framework.label}: ${count} statement${
                          count === 1 ? '' : 's'
                        }`}
                      >
                        {count === 0 ? '·' : count}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}


export default function EthicsPanel({
  question,
  activeGroupId,
  onSelectGroup,
}: EthicsPanelProps) {
  const classified = question.frameworks.reduce((sum, item) => sum + item.count, 0);
  const coverage =
    question.substantiveMessages > 0 ? Math.round(question.ethicsCoverage * 100) : 0;
  const distinctive = findDistinctiveGroup(question.groupProfiles);

  return (
    <Card className="border-slate-200/80 shadow-sm">
      <CardHeader className="flex flex-row items-start justify-between space-y-0 p-5 pb-3">
        <div>
          <CardTitle className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Scale className="h-4 w-4 text-slate-500" />
            Ethical perspectives
          </CardTitle>
          <p className="mt-1 text-xs text-slate-500">
            Each statement is embedded and matched with a Chroma k-NN query against a curated
            library of ethical-reasoning anchors.
          </p>
        </div>
        <span className="shrink-0 rounded-full border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-500">
          {classified} matched
        </span>
      </CardHeader>

      <CardContent className="p-5 pt-0">
        {!question.started ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-6 text-center">
            <p className="text-sm font-medium text-slate-600">
              This question has not started yet
            </p>
          </div>
        ) : (
          <CohortBar question={question} />
        )}

        {question.started && classified > 0 && (
          <GroupFrameworkMatrix
            question={question}
            activeGroupId={activeGroupId}
            onSelectGroup={onSelectGroup}
          />
        )}

        {question.started && (
          <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Explicit ethical reasoning</span>
              <span className="tabular-nums">{coverage}% of substantive statements</span>
            </div>
            <div className="h-1 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-slate-700 transition-[width] duration-500"
                style={{ width: `${coverage}%` }}
              />
            </div>

            {distinctive && (
              <p className="pt-1 text-xs leading-relaxed text-slate-600">
                <span className="font-medium text-slate-800">
                  {distinctive.profile.groupLabel}
                </span>{' '}
                has the most distinctive profile
                {distinctive.profile.dominantFramework ? (
                  <>
                    , leaning into{' '}
                    <span className="font-medium text-slate-800">
                      {
                        ETHICAL_FRAMEWORKS.find(
                          (framework) =>
                            framework.key === distinctive.profile.dominantFramework
                        )?.label
                      }
                    </span>
                  </>
                ) : null}
                .
              </p>
            )}

            {question.insight && (
              <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-600">
                {question.insight}
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

