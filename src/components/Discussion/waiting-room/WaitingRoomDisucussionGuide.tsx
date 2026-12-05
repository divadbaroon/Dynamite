import React from 'react';
import { BookOpen } from 'lucide-react';
import type { WaitingRoomGuideProps } from '@/types';
import { ScrollArea } from "@/components/ui/scroll-area";
import { HeaderContent } from '@/components/Discussion/discussion-guide/components/HeaderContent';

// Read-only preview of the discussion guide shown while students wait for
// the instructor to launch the session.
export default function WaitingRoomGuide({ discussion }: WaitingRoomGuideProps) {
  if (!discussion) return null;

  return (
    <section className="student-panel flex h-full flex-col overflow-hidden">
      <div className="flex flex-shrink-0 items-center gap-2.5 px-4 pb-3 pt-4 sm:px-5">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
          <BookOpen className="h-4 w-4" />
        </span>
        <h2 className="text-base font-semibold text-slate-900">Discussion Guide</h2>
      </div>

      <div className="min-h-0 flex-1">
        <ScrollArea className="h-full">
          <div className="space-y-6 px-4 pb-6 pt-1 sm:px-5">
            <HeaderContent task={discussion.task} scenario={discussion.scenario} />

            <section>
              <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Discussion points
              </h3>
              <ol className="space-y-2">
                {discussion.discussion_points?.map((point, index) => (
                  <li key={index} className="flex items-start gap-3 rounded-xl border border-slate-200/70 bg-white p-3">
                    <span className="mt-0.5 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">
                      {index + 1}
                    </span>
                    <p className="text-sm leading-relaxed text-slate-700">{point.content}</p>
                  </li>
                ))}
              </ol>
            </section>
          </div>
        </ScrollArea>
      </div>
    </section>
  );
}
