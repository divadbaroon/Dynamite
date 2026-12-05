"use client"

import { useMemo } from "react"
import type { FC } from 'react'
import { ReviewDialog } from "./components/ReviewDialog"
import { DiscussionPoints } from "./components/DiscussionPoints"
import { HeaderContent } from "./components/HeaderContent"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Header } from './components/Header'
import { FooterContent } from './components/FooterContent'

import { useAnswerManagement } from "@/lib/hooks/useAnswerManagement"
import { useReviewDialog } from "@/lib/hooks/useReviewDialog"
import { DiscussionGuideProps } from "@/types"

// Left panel of the live discussion: task/scenario context, the discussion
// point schedule with auto-generated key points, and review/submit.
// All timing comes in as props from the shared session clock - this
// component never keeps its own countdown.
const DiscussionGuide: FC<DiscussionGuideProps> = ({
  discussion,
  mode,
  groupId,
  userId,
  sharedAnswers,
  currentPointIndex,
  isRunning,
  isTimeUp,
  pointRemaining,
  pointDuration
}) => {
  const {
    editingPoint,
    editedContent,
    setEditingPoint,
    setEditedContent,
    handleDelete,
    handleSaveEdit,
    handleUndo
  } = useAnswerManagement({
    discussionId: discussion?.id,
    groupId,
    sharedAnswers
  });

  const {
    isReviewOpen,
    setIsReviewOpen,
    handleReview
  } = useReviewDialog({ isTimeUp });

  const discussionPointsProps = useMemo(() => 
    discussion ? {
      discussion,
      mode,
      currentPointIndex,
      pointRemaining,
      pointDuration,
      sharedAnswers,
      editingPoint,
      setEditingPoint,
      editedContent,
      setEditedContent,
      handleSaveEdit,
      handleDelete,
      handleUndo,
      isRunning
    } : null
  , [
    discussion,
    mode,
    currentPointIndex,
    pointRemaining,
    pointDuration,
    sharedAnswers,
    editingPoint,
    setEditingPoint,
    editedContent,
    setEditedContent,
    handleSaveEdit,
    handleDelete,
    handleUndo,
    isRunning
  ]);

  const reviewDialogProps = useMemo(() =>
    discussion && userId ? {
      isOpen: isReviewOpen,
      setIsOpen: setIsReviewOpen,
      isTimeUp,
      discussion,
      sharedAnswers,
      editingPoint,
      setEditingPoint,
      editedContent,
      setEditedContent,
      handleSaveEdit,
      handleDelete,
      handleUndo,
      groupId,
      // The actual current participant submitting answers, not
      // discussion.author (the instructor who created the session) - using
      // the instructor's id here made every real student's submission fail
      // RLS ("new row violates row-level security policy for table
      // answers"), since the answers table's INSERT policy checks
      // auth.uid() = user_id against whoever is actually authenticated and
      // submitting, not the session's creator.
      userId
    } : null
  , [
    discussion,
    userId,
    isReviewOpen,
    setIsReviewOpen,
    isTimeUp,
    sharedAnswers,
    editingPoint,
    setEditingPoint,
    editedContent,
    setEditedContent,
    handleSaveEdit,
    handleDelete,
    handleUndo,
    groupId
  ]);

  if (!discussion) return null;
  if (!groupId) return <div>Missing group ID</div>;
  if (!discussionPointsProps) return null;

  return (
    <section className="student-panel flex h-full flex-col overflow-hidden">
      <Header />

      <div className="min-h-0 flex-1">
        <ScrollArea className="h-full">
          <div className="space-y-6 px-4 pb-6 pt-1 sm:px-5">
            <HeaderContent 
              task={discussion.task}
              scenario={discussion.scenario}
              collapsible={mode === 'discussion'}
            />
            <DiscussionPoints {...discussionPointsProps} />
          </div>
        </ScrollArea>
      </div>

      {mode === 'discussion' && (
        <FooterContent isTimeUp={isTimeUp} handleReview={handleReview} />
      )}

      {isReviewOpen && discussion.author && reviewDialogProps && (
        <ReviewDialog {...reviewDialogProps} />
      )}
    </section>
  );
};

export default DiscussionGuide;
