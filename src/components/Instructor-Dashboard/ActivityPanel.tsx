'use client';

import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Activity, Users } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { QuestionAnalytics, GroupSummary } from '@/lib/analytics/types';
import { relativeTime } from './dashboard-utils';

interface ActivityPanelProps {
  question: QuestionAnalytics;
  groups: GroupSummary[];
  activeGroupId: string | null;
  onSelectGroup: (groupId: string) => void;
}

function ActivityTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ payload: { messages: number; groups: number } }>;
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] shadow-sm">
      <p className="font-medium text-slate-700">{label}</p>
      <p className="text-slate-500">{point.messages} messages</p>
      <p className="text-slate-500">{point.groups} groups talking</p>
    </div>
  );
}


export default function ActivityPanel({
  question,
  groups,
  activeGroupId,
  onSelectGroup,
}: ActivityPanelProps) {
  const totalMessages = groups.reduce((sum, group) => sum + group.messages, 0);
  const speakingGroups = groups.filter((group) => group.messages > 0);
  const silentGroups = groups.length - speakingGroups.length;
  const maxMessages = Math.max(1, ...groups.map((group) => group.messages));
  const lastActivity =
    groups
      .map((group) => group.lastActiveAt)
      .filter((value): value is string => Boolean(value))
      .sort()
      .reverse()[0] ?? null;

  return (
    <Card className="border-slate-200/80 shadow-sm">
      <CardHeader className="flex flex-row items-start justify-between space-y-0 p-5 pb-2">
        <div>
          <CardTitle className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Activity className="h-4 w-4 text-slate-500" />
            Who is talking, and when
          </CardTitle>
          <p className="mt-1 text-xs text-slate-500">
            Message volume across the question, then participation per group. Silence is data too.
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-lg font-semibold tabular-nums text-slate-900">{totalMessages}</p>
          <p className="text-[10px] uppercase tracking-wide text-slate-400">messages</p>
        </div>
      </CardHeader>

      <CardContent className="p-5 pt-0">
        {question.activity.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-6 text-center">
            <p className="text-sm font-medium text-slate-600">No activity in this window</p>
          </div>
        ) : (
          <div className="h-36 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={question.activity}
                margin={{ top: 8, right: 6, left: -26, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="activityFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#334155" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="#334155" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eef2f7" />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 10, fill: '#94a3b8' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 10, fill: '#94a3b8' }}
                  axisLine={false}
                  tickLine={false}
                  width={40}
                />
                <Tooltip content={<ActivityTooltip />} cursor={{ stroke: '#cbd5e1' }} />
                <Area
                  type="monotone"
                  dataKey="messages"
                  stroke="#334155"
                  strokeWidth={2}
                  fill="url(#activityFill)"
                  dot={{ r: 2, fill: '#334155', strokeWidth: 0 }}
                  activeDot={{ r: 4 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}

        <div className="mt-4 space-y-1.5">
          {[...groups]
            .sort((a, b) => b.messages - a.messages)
            .map((group) => {
              const width = Math.round((group.messages / maxMessages) * 100);
              const isActive = activeGroupId === group.id;

              return (
                <button
                  key={group.id}
                  type="button"
                  onClick={() => onSelectGroup(group.id)}
                  className={`flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left transition ${
                    isActive ? 'bg-slate-900 text-white' : 'hover:bg-slate-50'
                  }`}
                >
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: group.color }}
                  />
                  <span className="w-16 shrink-0 truncate text-xs font-medium">
                    {group.label}
                  </span>
                  <span
                    className={`h-1.5 flex-1 overflow-hidden rounded-full ${
                      isActive ? 'bg-white/20' : 'bg-slate-100'
                    }`}
                  >
                    <span
                      className={`block h-full rounded-full ${
                        isActive ? 'bg-white' : 'bg-slate-700'
                      }`}
                      style={{ width: `${width}%` }}
                    />
                  </span>
                  <span className="w-14 shrink-0 text-right text-[11px] tabular-nums">
                    {group.messages} msg
                  </span>
                  <span
                    className={`hidden w-14 shrink-0 items-center justify-end gap-1 text-[10px] sm:flex ${
                      isActive ? 'text-white/70' : 'text-slate-400'
                    }`}
                  >
                    <Users className="h-3 w-3" />
                    {group.speakers.length}
                  </span>
                </button>
              );
            })}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px] text-slate-400">
          <span>
            {speakingGroups.length}/{groups.length || 0} groups contributed
            {silentGroups > 0 ? ` · ${silentGroups} silent` : ''}
          </span>
          <span>
            {groups.length > 0
              ? `avg ${(totalMessages / groups.length).toFixed(1)} msg/group`
              : 'no groups yet'}
          </span>
          <span>last message {relativeTime(lastActivity)}</span>
        </div>
      </CardContent>
    </Card>
  );
}

