"use client"

import React, { useEffect, useRef } from 'react'
import { Loader2, Sparkles } from 'lucide-react'
import ChatWindow from '@/components/Discussion/chat-window/ChatWindow'
import DiscussionGuide from '@/components/Discussion/discussion-guide/DiscussionGuide'
import StudentViewInfoBanner from '@/components/Discussion/StudentViewInfoBanner'
import SessionHeader from '@/components/Discussion/SessionHeader'
import { useDiscussion } from '@/lib/hooks/useDiscussion'
import { useSessionClock } from '@/lib/hooks/useSessionClock'
import { useSharedAnswers } from '@/lib/hooks/sharedAnswers'
import { useGroupMessages } from '@/lib/hooks/groupMessages'
import { useSupabaseUser } from '@/lib/hooks/supabaseUser'
import { useAnalysisRunner } from "@/lib/hooks/useAnalysisRunner"
import { updateCurrentPoint } from '@/lib/actions/discussion'
import { DiscussionClientProps } from '@/types'

export default function DiscussionClient({ discussionId, groupId }: DiscussionClientProps) {

    // Get current user information
    const { user } = useSupabaseUser()

    // Session data + realtime updates (status, has_launched, current_point)
    const {
        discussion,
        loading: discussionLoading,
        error,
        isRunning,
        currentPointIndex: dbPointIndex,
    } = useDiscussion(discussionId)

    // Shared, server-synced session clock. Every student derives the
    // countdown AND the active discussion point from
    // (server now - sessions.has_launched), so all screens agree.
    const clock = useSessionClock(discussion)
    const currentPointIndex = clock.isLaunched ? clock.pointIndex : dbPointIndex
    const isTimeUp = clock.isTimeUp

    // Keep sessions.current_point in step with the schedule for the
    // instructor dashboard. Idempotent - every client writes the same value.
    const lastWrittenPoint = useRef<number | null>(null)
    useEffect(() => {
        if (!discussion?.id || !clock.isLaunched) return
        if (currentPointIndex <= (discussion.current_point ?? 0)) return
        if (lastWrittenPoint.current === currentPointIndex) return
        lastWrittenPoint.current = currentPointIndex
        updateCurrentPoint(discussion.id, currentPointIndex).then(({ error }) => {
            if (error) console.log('[DiscussionClient] Error updating current point:', error)
        })
    }, [discussion?.id, discussion?.current_point, clock.isLaunched, currentPointIndex])

    // Used to maintain scroll position during updates
    const scrollAreaRef = useRef<HTMLDivElement>(null) as React.RefObject<HTMLDivElement>

    // Hook for managing real-time messages
    const { messages, loading: messagesLoading, isSubscribed } = useGroupMessages(groupId, user, scrollAreaRef)

    // Hook for managing real-time shared answers 
    const { sharedAnswers } = useSharedAnswers(discussionId, groupId)
    
    // Get current discussion point
    const currentPoint = discussion?.discussion_points?.[currentPointIndex] || null;

    // Combined hook for running all analyses
    const { 
        isAnalyzingTranscript,
        transcriptStatus,
        isAnalyzingEthics,
        ethicsStatus
    } = useAnalysisRunner({
        discussionId: discussion?.id || '',
        groupId,
        messages,
        isTimeUp,
        currentPoint: currentPoint!,
        sharedAnswers
    })

    const isLoading = discussionLoading || messagesLoading

    if (isLoading) {
        return (
            <div className="student-ui flex h-[calc(100dvh-64px)] w-full flex-col items-center justify-center gap-3">
                <Loader2 className="h-8 w-8 animate-spin text-indigo-500" />
                <p className="text-sm text-slate-500">Joining your group…</p>
            </div>
        )
    }

    if (error) {
        return (
            <div className="student-ui flex h-[calc(100dvh-64px)] w-full flex-col items-center justify-center p-4">
                <div className="student-panel max-w-md p-6 text-center">
                    <p className="text-base font-semibold text-slate-900">Something went wrong</p>
                    <p className="mt-1 text-sm text-rose-600">{error}</p>
                </div>
            </div>
        )
    }

    const analysisMessages = [
        isAnalyzingTranscript && transcriptStatus ? `Key points: ${transcriptStatus}` : null,
        isAnalyzingEthics && ethicsStatus ? `Perspectives: ${ethicsStatus}` : null,
    ].filter(Boolean) as string[]

    return (
        <div className="student-ui flex min-h-[calc(100dvh-64px)] flex-col gap-3 p-3 sm:gap-4 sm:p-4 lg:h-[calc(100dvh-64px)] lg:overflow-hidden">
            {discussion && (
                <SessionHeader
                    title={discussion.title}
                    status={discussion.status}
                    clock={clock}
                    totalPoints={discussion.discussion_points?.length ?? 0}
                />
            )}

            <StudentViewInfoBanner discussionId={discussionId} groupId={groupId} />

            <div className="grid flex-1 gap-3 sm:gap-4 lg:min-h-0 lg:grid-cols-2">
                {/* Discussion Guide Panel */}
                <div className="h-[78dvh] lg:h-auto lg:min-h-0">
                    <DiscussionGuide
                        mode="discussion"
                        discussion={discussion}
                        groupId={groupId}
                        userId={user?.id}
                        sharedAnswers={sharedAnswers}
                        currentPointIndex={currentPointIndex}
                        isRunning={isRunning}
                        isTimeUp={isTimeUp}
                        pointRemaining={clock.pointRemaining}
                        pointDuration={clock.pointDuration}
                    />
                </div>

                {/* Chat Window Panel */}
                <div className="h-[78dvh] lg:h-auto lg:min-h-0">
                    <ChatWindow
                        groupId={groupId}
                        discussionId={discussionId}
                        messages={messages}
                        isTimeUp={isTimeUp}
                        loading={messagesLoading}
                        isChannelReady={isSubscribed}
                        scrollAreaRef={scrollAreaRef}
                        user={user}
                        currentPointIndex={currentPointIndex}
                    />
                </div>
            </div>

            {/* Analysis Status Indicators */}
            {analysisMessages.length > 0 && (
                <div className="pointer-events-none fixed bottom-4 left-4 z-40 space-y-2">
                    {analysisMessages.map((msg) => (
                        <div
                            key={msg}
                            className="flex items-center gap-2 rounded-full border border-slate-200 bg-white/95 px-3 py-1.5 text-xs text-slate-600 shadow-sm backdrop-blur"
                        >
                            <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
                            {msg}
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}
