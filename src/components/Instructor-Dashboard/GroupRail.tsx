'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, MessageSquare, Search, Users } from 'lucide-react';
import type { GroupEthicsProfile, GroupSummary } from '@/lib/analytics/types';
import { FRAMEWORK_BY_KEY } from '@/lib/analytics/types';
import type { Message } from '@/types';
import {
  initials,
  messageGroupKey,
  timeOfDay,
  type EvidenceIndex,
} from './dashboard-utils';

interface GroupRailProps {
  groups: GroupSummary[];
  profiles: GroupEthicsProfile[];
  messages: Message[];
  selectedGroupId: string | null;
  activeMessageId: string | null;
  evidenceIndex: EvidenceIndex;
  onSelectGroup: (groupId: string | null) => void;
}

function FrameworkPills({ profile }: { profile: GroupEthicsProfile }) {
  const entries = Object.entries(profile.byFramework)
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);

  if (entries.length === 0) {
    return <p className="text-[10px] text-slate-400">No explicit ethical framing</p>;
  }

  return (
    <div className="flex flex-wrap gap-1">
      {entries.map(([key, count]) => {
        const framework = FRAMEWORK_BY_KEY[key as keyof typeof FRAMEWORK_BY_KEY];
        if (!framework) return null;
        return (
          <span
            key={key}
            className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium"
            style={{
              backgroundColor: `${framework.color}18`,
              color: framework.color,
            }}
            title={framework.principle}
          >
            {framework.short}
            <span className="opacity-70">{count}</span>
          </span>
        );
      })}
    </div>
  );
}

function RosterRow({
  group,
  profile,
  active,
  onClick,
}: {
  group: GroupSummary;
  profile: GroupEthicsProfile | undefined;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full rounded-lg border p-2.5 text-left transition ${
        active
          ? 'border-slate-900 bg-slate-900 text-white'
          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: group.color }}
          />
          <span className="truncate text-xs font-semibold">{group.label}</span>
        </span>
        <span
          className={`shrink-0 text-[10px] tabular-nums ${
            active ? 'text-white/70' : 'text-slate-400'
          }`}
        >
          {profile?.messages ?? group.messages} msg
        </span>
      </div>

      <div className="mt-1.5 flex items-center justify-between gap-2">
        <span
          className={`flex items-center gap-1 text-[10px] ${
            active ? 'text-white/60' : 'text-slate-400'
          }`}
        >
          <Users className="h-3 w-3" />
          {profile?.speakers.length ?? group.speakers.length} speakers
        </span>
        {profile ? (
          <div className={active ? 'opacity-90' : ''}>
            <FrameworkPills profile={profile} />
          </div>
        ) : null}
      </div>
    </button>
  );
}

export default function GroupRail({
  groups,
  profiles,
  messages,
  selectedGroupId,
  activeMessageId,
  evidenceIndex,
  onSelectGroup,
}: GroupRailProps) {
  const [query, setQuery] = useState('');
  const messageNodes = useRef(new Map<string, HTMLDivElement>());

  const selectedGroup = groups.find((group) => group.id === selectedGroupId) ?? null;
  const selectedProfile = profiles.find((profile) => profile.groupId === selectedGroupId);

  const roster = useMemo(() => {
    const messageCounts = new Map(profiles.map((profile) => [profile.groupId, profile.messages]));
    return [...groups].sort((a, b) => {
      const countA = messageCounts.get(a.id) ?? a.messages;
      const countB = messageCounts.get(b.id) ?? b.messages;
      return countB - countA;
    });
  }, [groups, profiles]);

  const transcript = useMemo(() => {
    if (!selectedGroupId) return [];
    const needle = query.trim().toLowerCase();
    return messages
      .filter((message) => messageGroupKey(message) === selectedGroupId)
      .filter((message) => !needle || message.content.toLowerCase().includes(needle))
      .sort(
        (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      );
  }, [messages, query, selectedGroupId]);

  useEffect(() => {
    if (!activeMessageId) return;
    const node = messageNodes.current.get(activeMessageId);
    if (node) node.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [activeMessageId, selectedGroupId]);

  return (
    <Card className="border-slate-200/80 shadow-sm">
      {!selectedGroup ? (
        <>
          <CardHeader className="p-5 pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Users className="h-4 w-4 text-slate-500" />
              Group transcripts
            </CardTitle>
            <p className="mt-1 text-xs text-slate-500">
              Pick a group to read the conversation behind the analytics. Every chip and heatmap
              cell links here.
            </p>
          </CardHeader>
          <CardContent className="space-y-2 p-5 pt-2">
            {roster.length === 0 && (
              <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/60 p-6 text-center text-xs text-slate-500">
                No groups have joined this discussion yet.
              </div>
            )}
            {roster.map((group) => (
              <RosterRow
                key={group.id}
                group={group}
                profile={profiles.find((profile) => profile.groupId === group.id)}
                active={false}
                onClick={() => onSelectGroup(group.id)}
              />
            ))}
          </CardContent>
        </>
      ) : (
        <>
          <CardHeader className="p-4 pb-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <button
                  type="button"
                  onClick={() => onSelectGroup(null)}
                  className="mb-1 inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-900"
                >
                  <ArrowLeft className="h-3 w-3" /> All groups
                </button>
                <CardTitle className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: selectedGroup.color }}
                  />
                  {selectedGroup.label}
                </CardTitle>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {selectedProfile?.messages ?? selectedGroup.messages} messages ·{' '}
                  {selectedProfile?.speakers.length ?? selectedGroup.speakers.length} speakers
                </p>
              </div>
            </div>

            {selectedProfile && (
              <div className="mt-2">
                <FrameworkPills profile={selectedProfile} />
              </div>
            )}

            <div className="relative mt-3">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search this transcript"
                className="w-full rounded-md border border-slate-200 bg-white py-1.5 pl-7 pr-2 text-xs text-slate-700 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none"
              />
            </div>
          </CardHeader>


          <CardContent className="p-3 pt-0">
            <div className="max-h-[460px] space-y-2 overflow-y-auto pr-1">
              {transcript.length === 0 && (
                <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/60 p-6 text-center">
                  <MessageSquare className="mx-auto mb-2 h-5 w-5 text-slate-300" />
                  <p className="text-xs text-slate-500">
                    {query.trim()
                      ? 'No messages match that search.'
                      : 'This group has not spoken in this question yet.'}
                  </p>
                </div>
              )}

              {transcript.map((message) => {
                const tag = evidenceIndex.get(message.id);
                const isActive = activeMessageId === message.id;

                return (
                  <div
                    key={message.id}
                    ref={(node) => {
                      if (node) messageNodes.current.set(message.id, node);
                      else messageNodes.current.delete(message.id);
                    }}
                    className={`rounded-lg border p-2.5 transition ${
                      isActive
                        ? 'border-amber-300 bg-amber-50 ring-1 ring-amber-200'
                        : 'border-slate-100 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[9px] font-semibold text-white"
                          style={{ backgroundColor: selectedGroup.color }}
                        >
                          {initials(message.username ?? '?')}
                        </span>
                        <span className="truncate text-xs font-medium text-slate-700">
                          {message.username ?? 'Unknown'}
                        </span>
                      </div>
                      <span className="shrink-0 text-[10px] tabular-nums text-slate-400">
                        {timeOfDay(message.created_at)}
                      </span>
                    </div>

                    <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                      {message.content}
                    </p>

                    {tag && (tag.themes.length > 0 || tag.frameworks.length > 0) && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {tag.themes.map((theme) => (
                          <span
                            key={`theme-${theme}`}
                            className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600"
                          >
                            {theme}
                          </span>
                        ))}
                        {tag.frameworks.map((framework) => (
                          <span
                            key={`framework-${framework.label}`}
                            className="rounded px-1.5 py-0.5 text-[10px] font-medium"
                            style={{
                              backgroundColor: `${framework.color}18`,
                              color: framework.color,
                            }}
                          >
                            {framework.label}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </CardContent>
        </>
      )}
    </Card>
  );
}

