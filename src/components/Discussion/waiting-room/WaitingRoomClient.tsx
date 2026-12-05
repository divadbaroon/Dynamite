"use client"

import React, { useState, useEffect } from 'react';

import { useRouter } from 'next/navigation';

import { Clock, Hourglass, ListChecks, Loader2, Mic } from 'lucide-react';

import { Button } from "@/components/ui/button";

import WaitingRoomGuide from '@/components/Discussion/waiting-room/WaitingRoomDisucussionGuide'
import AudioCheckDialog from '@/components/Discussion/audio/AudioCheckDialog'
import { InfoTooltip } from '@/components/ui/info-tooltip'

import { getDiscussionById } from "@/lib/actions/discussion";
import { useDiscussionStatus } from '@/lib/hooks/useDiscussionStatus';

import { handleDiscussionTransition } from '@/lib/actions/discussion-transition';

import type { Discussion, WaitingRoomClientProps } from '@/types';

export default function WaitingRoomClient({ discussionId, groupId }: WaitingRoomClientProps) {
  const [discussion, setDiscussion] = useState<Discussion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [isAudioCheckOpen, setIsAudioCheckOpen] = useState(false);
  const router = useRouter();

  const handleDiscussionStart = async () => {
    if (isTransitioning) return;
    
    await handleDiscussionTransition({
      discussionId,
      groupId,
      onTransitionStart: () => setIsTransitioning(true),
      onTransitionError: () => setIsTransitioning(false),
      navigate: router.replace
    });
  };

  useDiscussionStatus({
    discussionId,
    onDiscussionStart: handleDiscussionStart
  });

  useEffect(() => {
    if (!discussionId) {
      setError("No discussion ID provided");
      setLoading(false);
      return;
    }

    const fetchDiscussion = async () => {
      try {
        const { discussion, error } = await getDiscussionById(discussionId);
        if (error) throw error;
        if (!discussion) {
          setError("Session not found");
          return;
        }

        setDiscussion(discussion);
        
        if (discussion.status === 'active') {
          handleDiscussionStart();
        }
      } catch (error) {
        console.log("Error fetching discussion:", error);
        setError("Failed to load discussion data");
      } finally {
        setLoading(false);
      }
    };

    fetchDiscussion();
  }, [discussionId]);
  
  if (loading) {
    return (
      <div className="student-ui flex h-[calc(100dvh-64px)] w-full flex-col items-center justify-center gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-500" />
        <p className="text-sm text-slate-500">Loading session…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="student-ui flex h-[calc(100dvh-64px)] w-full flex-col items-center justify-center p-4">
        <div className="student-panel max-w-md p-6 text-center">
          <p className="text-base font-semibold text-slate-900">We couldn&apos;t load this session</p>
          <p className="mt-1 text-sm text-rose-600">{error}</p>
          <Button variant="outline" className="mt-4" onClick={() => router.push('/')}>
            Return home
          </Button>
        </div>
      </div>
    );
  }

  const totalMinutes = discussion?.time_left ? Math.round(discussion.time_left / 60) : null;
  const pointCount = discussion?.discussion_points?.length ?? 0;

  return (
    <div className="student-ui flex min-h-[calc(100dvh-64px)] w-full flex-col gap-3 p-3 sm:gap-4 sm:p-4 lg:h-[calc(100dvh-64px)] lg:overflow-hidden">
      <AudioCheckDialog open={isAudioCheckOpen} onOpenChange={setIsAudioCheckOpen} />

      <div className="grid flex-1 gap-3 sm:gap-4 lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {/* Status / get-ready panel */}
        <section className="student-panel flex flex-col items-center justify-center gap-6 p-6 text-center sm:p-10 lg:order-2">
          <div className="relative flex h-20 w-20 items-center justify-center">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-indigo-200 opacity-40" />
            <span className="absolute inline-flex h-16 w-16 rounded-full bg-indigo-100" />
            {isTransitioning ? (
              <Loader2 className="relative h-7 w-7 animate-spin text-indigo-600" />
            ) : (
              <Hourglass className="relative h-7 w-7 text-indigo-600" />
            )}
          </div>

          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-amber-700 ring-1 ring-inset ring-amber-200">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
              {isTransitioning ? 'Starting' : 'Waiting room'}
            </span>
            <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">
              {isTransitioning ? 'Joining the discussion…' : 'Waiting for your instructor to start'}
            </h1>
            <p className="mx-auto max-w-sm text-sm leading-relaxed text-slate-500">
              You&apos;ll be moved in automatically - and your timer will match everyone else&apos;s - the moment the session starts.
            </p>
          </div>

          {(totalMinutes || pointCount > 0) && (
            <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-slate-600">
              {totalMinutes ? (
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1">
                  <Clock className="h-3.5 w-3.5 text-slate-400" />
                  {totalMinutes} min session
                </span>
              ) : null}
              {pointCount > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1">
                  <ListChecks className="h-3.5 w-3.5 text-slate-400" />
                  {pointCount} discussion point{pointCount === 1 ? '' : 's'}
                </span>
              )}
            </div>
          )}

          <div className="w-full max-w-sm rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-left">
            <p className="text-sm font-medium text-slate-900">While you wait</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Read through the guide, then do a quick audio check so your group can hear you clearly.
            </p>
            <div className="mt-3 flex items-center gap-1.5">
              <Button variant="outline" size="sm" className="bg-white" onClick={() => setIsAudioCheckOpen(true)}>
                <Mic className="mr-2 h-4 w-4" />
                Check my audio
              </Button>
              <InfoTooltip text="Record a few seconds and play it back to check for background noise, room echo, or audio bleeding in from another call (e.g. Zoom) before the discussion starts." />
            </div>
          </div>
        </section>

        {/* Guide preview */}
        <div className="h-[70dvh] lg:order-1 lg:h-auto lg:min-h-0">
          <WaitingRoomGuide discussion={discussion} />
        </div>
      </div>
    </div>
  );
}
