import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Trash2, Plus, Pencil, Check, Undo2 } from "lucide-react"
import PointTimerDisplay from './PointTimerDisplay'
import { cn } from "@/lib/utils"

import { DiscussionPointsProps, DiscussionPoint } from "@/types"

// Vertical stepper of the session's discussion points. The active point is
// driven by the shared session clock (see useSessionClock), so it moves for
// every student at the same moment; students can't jump ahead.
export function DiscussionPoints({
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
}: DiscussionPointsProps) {
  const points = discussion.discussion_points;

  const renderActiveContent = (index: number) => {
    if (mode === 'waiting-room') return null;
    if (mode === 'usage-check') {
      return (
        <div className="text-sm text-slate-600">
          This section will be available during the discussion.
        </div>
      );
    }

    const bulletPoints = sharedAnswers[`point${index}`] || [];

    const sortedBulletPoints = [...bulletPoints].sort((a, b) => {
      const aDeleted = typeof a === 'object' && a.isDeleted;
      const bDeleted = typeof b === 'object' && b.isDeleted;
      return Number(aDeleted) - Number(bDeleted);
    });

    const isAdding = editingPoint?.index === index && editingPoint?.bulletIndex === -1;

    return (
      <div className="mt-3">
        <div className="mb-2 flex items-center justify-between">
          <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Your group&apos;s key points
          </h4>
          {sortedBulletPoints.length > 0 && !isAdding && (
            <Button
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs text-indigo-600 hover:bg-indigo-50 hover:text-indigo-700"
              onClick={() => {
                setEditingPoint({ index, bulletIndex: -1 });
                setEditedContent('');
              }}
            >
              <Plus className="mr-1 h-3.5 w-3.5" />
              Add
            </Button>
          )}
        </div>

        {sortedBulletPoints.length > 0 ? (
          <ul className="space-y-1.5">
            {sortedBulletPoints.map((point, i) => {
              const originalIndex = bulletPoints.indexOf(point);
              const isDeleted = typeof point === 'object' && point.isDeleted;
              const content = typeof point === 'string' ? point : point.content;
              const isEditing = editingPoint?.index === index && editingPoint?.bulletIndex === originalIndex;

              if (isEditing) {
                return (
                  <li key={i} className="flex items-center gap-2 rounded-lg bg-white p-1.5 ring-2 ring-indigo-200">
                    <Input
                      className="h-8 flex-1 border-0 shadow-none focus-visible:ring-0"
                      value={editedContent}
                      onChange={(e) => setEditedContent(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          handleSaveEdit(index, originalIndex, editedContent);
                        } else if (e.key === 'Escape') {
                          setEditingPoint(null);
                        }
                      }}
                      autoFocus
                    />
                    <Button size="sm" className="h-8 bg-indigo-600 hover:bg-indigo-700" onClick={() => handleSaveEdit(index, originalIndex, editedContent)}>
                      <Check className="mr-1 h-3.5 w-3.5" /> Save
                    </Button>
                    <Button size="sm" variant="ghost" className="h-8" onClick={() => setEditingPoint(null)}>
                      Cancel
                    </Button>
                  </li>
                );
              }

              return (
                <li
                  key={i}
                  className={cn(
                    "group flex items-start gap-2.5 rounded-lg border px-3 py-2 transition-colors",
                    isDeleted
                      ? "border-dashed border-slate-200 bg-transparent"
                      : "border-slate-200/80 bg-white hover:border-slate-300"
                  )}
                >
                  <span className={cn("mt-[7px] h-1.5 w-1.5 flex-shrink-0 rounded-full", isDeleted ? "bg-slate-300" : "bg-indigo-400")} />
                  <p className={cn("min-w-0 flex-1 break-words text-sm leading-relaxed", isDeleted ? "text-slate-400 line-through" : "text-slate-700")}>
                    {content}
                  </p>
                  <div className="flex flex-shrink-0 gap-0.5 opacity-70 transition-opacity group-hover:opacity-100">
                    {isDeleted ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-xs text-indigo-600 hover:bg-indigo-50 hover:text-indigo-700"
                        onClick={() => handleUndo(index, originalIndex)}
                      >
                        <Undo2 className="mr-1 h-3.5 w-3.5" />
                        Undo
                      </Button>
                    ) : (
                      <>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-slate-500 hover:text-slate-900"
                          aria-label="Edit point"
                          onClick={() => {
                            setEditingPoint({ index, bulletIndex: originalIndex });
                            setEditedContent(content);
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                          aria-label="Delete point"
                          onClick={() => handleDelete(index, originalIndex)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : !isAdding ? (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-5 text-center">
            <div className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-indigo-500 [animation-delay:-0.3s]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-indigo-500 [animation-delay:-0.15s]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-indigo-500" />
            </div>
            <p className="max-w-xs text-xs leading-relaxed text-slate-500">
              Listening to your group. Key points will appear here as you talk.
            </p>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs text-indigo-600 hover:bg-indigo-50 hover:text-indigo-700"
              onClick={() => {
                setEditingPoint({ index, bulletIndex: -1 });
                setEditedContent('');
              }}
            >
              <Plus className="mr-1 h-3.5 w-3.5" />
              Add one yourself
            </Button>
          </div>
        ) : null}

        {isAdding && (
          <div className="mt-2 flex items-center gap-2 rounded-lg bg-white p-1.5 ring-2 ring-indigo-200">
            <Input
              className="h-8 flex-1 border-0 shadow-none focus-visible:ring-0"
              value={editedContent}
              onChange={(e) => setEditedContent(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  handleSaveEdit(index, bulletPoints.length, editedContent);
                } else if (e.key === 'Escape') {
                  setEditingPoint(null);
                }
              }}
              placeholder="Write a key point…"
              autoFocus
            />
            <Button size="sm" className="h-8 bg-indigo-600 hover:bg-indigo-700" onClick={() => handleSaveEdit(index, bulletPoints.length, editedContent)}>
              Save
            </Button>
            <Button size="sm" variant="ghost" className="h-8" onClick={() => setEditingPoint(null)}>
              Cancel
            </Button>
          </div>
        )}

        <PointTimerDisplay
          remaining={pointRemaining}
          duration={pointDuration}
          currentPointIndex={currentPointIndex}
          totalPoints={points.length}
        />
      </div>
    );
  };

  return (
    <section>
      <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
        Discussion points
      </h3>
      <ol className="relative space-y-2">
        {points.map((point: DiscussionPoint, index: number) => {
          const state = index < currentPointIndex ? 'done' : index === currentPointIndex ? 'active' : 'upcoming';
          return (
            <li
              key={index}
              className={cn(
                "rounded-xl border p-3 transition-colors sm:p-4",
                state === 'active' && "border-indigo-200 bg-indigo-50/40 shadow-[0_0_0_4px_rgb(99_102_241/0.06)]",
                state === 'done' && "border-slate-200/70 bg-white",
                state === 'upcoming' && "border-slate-200/70 bg-white"
              )}
              aria-current={state === 'active' ? 'step' : undefined}
            >
              <div className="flex items-start gap-3">
                <span
                  className={cn(
                    "mt-0.5 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                    state === 'active' && "bg-indigo-600 text-white",
                    state === 'done' && "bg-emerald-100 text-emerald-700",
                    state === 'upcoming' && "bg-slate-100 text-slate-500"
                  )}
                >
                  {state === 'done' ? <Check className="h-3.5 w-3.5" /> : index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    {state === 'active' && mode === 'discussion' && (
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-indigo-600">Now discussing</span>
                    )}
                    {state === 'done' && (
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-600">Done</span>
                    )}
                    {state === 'upcoming' && mode === 'discussion' && index === currentPointIndex + 1 && (
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Up next</span>
                    )}
                  </div>
                  <p
                    className={cn(
                      "text-sm leading-relaxed",
                      state === 'active' ? "font-medium text-slate-900" : state === 'done' ? "text-slate-500" : "text-slate-400"
                    )}
                  >
                    {point.content}
                  </p>
                  {state === 'active' && renderActiveContent(index)}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
