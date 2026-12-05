import { memo } from 'react'
import { ClipboardCheck } from 'lucide-react'
import { Button } from "@/components/ui/button"

interface FooterContentProps {
  isTimeUp: boolean;
  handleReview: () => void;
}

const FooterContentComponent = ({ isTimeUp, handleReview }: FooterContentProps) => (
  <div className="flex flex-shrink-0 items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/60 px-4 py-3 sm:px-5">
    <p className="text-xs text-slate-500">
      {isTimeUp
        ? "Time's up - review and submit your group's answers."
        : 'Check your key points any time before the session ends.'}
    </p>
    <Button
      onClick={handleReview}
      className="h-9 flex-shrink-0 rounded-lg bg-indigo-600 px-4 text-white hover:bg-indigo-700"
    >
      <ClipboardCheck className="mr-1.5 h-4 w-4" />
      Review answers
    </Button>
  </div>
);

FooterContentComponent.displayName = 'FooterContent';
export const FooterContent = memo(FooterContentComponent);
