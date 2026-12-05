'use client';

import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Clock3, MessagesSquare, Users } from 'lucide-react';
import type { GroupSummary, QuestionAnalytics } from '@/lib/analytics/types';
import type { Message } from '@/types';
import GroupAnswerPanel from './GroupAnswerPanel';
import EthicsPanel from './EthicsPanel';
import ActivityPanel from './ActivityPanel';
import GroupRail from './GroupRail';
import {
  buildEvidenceIndex,
  filterMessagesForQuestion,
  messageGroupKey,
} from './dashboard-utils';

interface QuestionWorkspaceProps {
  question: QuestionAnalytics;
  groups: GroupSummary[];
  messages: Message[];
  until: string | null;
  liveQuestionIndex: number;
  activeGroupId: string | null;
  activeMessageId: string | null;
  onSelectGroup: (groupId: string | null, messageId?: string) => void;
}

function QuestionBrief({
  question,
  live,
}: {
  question: QuestionAnalytics;
  live: boolean;
}) {
  const status = !question.started ? 'Upcoming' : live ? 'Live now' : 'Wrapped up';

  return (
    <Card className="border-slate-200/80 bg-white shadow-sm">
      <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-xs font-semibold text-white">
            Q{question.index + 1}
          </span>
          <div>
            <p className="text-sm font-semibold leading-snug text-slate-900">
              {question.content}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
              <span
                className={`inline-flex items-center gap-1 font-medium ${
                  live ? 'text-emerald-600' : 'text-slate-500'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    live ? 'animate-pulse bg-emerald-500' : 'bg-slate-400'
                  }`}
                />
                {status}
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock3 className="h-3 w-3" />
                {question.startAt ? new Date(question.startAt).toLocaleTimeString('en-US', {
                  hour: '2-digit',
                  minute: '2-digit',
                }) : '—'}
                {question.endAt
                  ? ` – ${new Date(question.endAt).toLocaleTimeString('en-US', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}`
                  : ''}
              </span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-4">
          <div className="text-right">
            <p className="text-lg font-semibold tabular-nums text-slate-900">
              {question.messages}
            </p>
            <p className="flex items-center justify-end gap-1 text-[10px] uppercase tracking-wide text-slate-400">
              <MessagesSquare className="h-3 w-3" /> messages
            </p>
          </div>
          <div className="text-right">
            <p className="text-lg font-semibold tabular-nums text-slate-900">
              {question.groups}
            </p>
            <p className="flex items-center justify-end gap-1 text-[10px] uppercase tracking-wide text-slate-400">
              <Users className="h-3 w-3" /> groups
            </p>
          </div>
          <div className="text-right">
            <p className="text-lg font-semibold tabular-nums text-slate-900">
              {question.students}
            </p>
            <p className="text-[10px] uppercase tracking-wide text-slate-400">speakers</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default function QuestionWorkspace({
  question,
  groups,
  messages,
  until,
  liveQuestionIndex,
  activeGroupId,
  activeMessageId,
  onSelectGroup,
}: QuestionWorkspaceProps) {
  const evidenceIndex = buildEvidenceIndex(question);
  const questionMessages = filterMessagesForQuestion({ messages, question, until });
  const groupColors = groups.reduce<Record<string, string>>((acc, group) => {
    acc[group.id] = group.color;
    return acc;
  }, {});

  // Question-scoped group stats: the header can stay session-wide, but these
  // panels must only reflect the question that is currently open.
  const profileById = new Map(
    question.groupProfiles.map((profile) => [profile.groupId, profile])
  );
  const activityById = new Map<
    string,
    { first: string | null; last: string | null }
  >();
  for (const message of questionMessages) {
    const key = messageGroupKey(message);
    const entry = activityById.get(key) ?? { first: null, last: null };
    if (!entry.first || message.created_at < entry.first) entry.first = message.created_at;
    if (!entry.last || message.created_at > entry.last) entry.last = message.created_at;
    activityById.set(key, entry);
  }

  const questionGroups: GroupSummary[] = groups.map((group) => {
    const profile = profileById.get(group.id);
    const activity = activityById.get(group.id);
    return {
      ...group,
      messages: profile?.messages ?? 0,
      speakers: profile?.speakers ?? [],
      firstActiveAt: activity?.first ?? null,
      lastActiveAt: activity?.last ?? null,
    };
  });

  return (
    <div className="space-y-4">
      <QuestionBrief question={question} live={question.index === liveQuestionIndex} />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-8">
          <GroupAnswerPanel
            question={question}
            totalGroups={groups.length}
            groupColors={groupColors}
            activeGroupId={activeGroupId}
            onSelectGroup={onSelectGroup}
          />
          <ActivityPanel
            question={question}
            groups={questionGroups}
            activeGroupId={activeGroupId}
            onSelectGroup={(groupId) => onSelectGroup(groupId)}
          />
        </div>

        <div className="xl:col-span-4">
          <div className="space-y-4 xl:sticky xl:top-4 xl:max-h-[calc(100vh-2rem)] xl:overflow-y-auto xl:pr-1">
            <EthicsPanel
              question={question}
              activeGroupId={activeGroupId}
              onSelectGroup={(groupId) => onSelectGroup(groupId)}
            />
            <GroupRail
              groups={questionGroups}
              profiles={question.groupProfiles}
              messages={questionMessages}
              selectedGroupId={activeGroupId}
              activeMessageId={activeMessageId}
              evidenceIndex={evidenceIndex}
              onSelectGroup={(groupId) => onSelectGroup(groupId)}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
