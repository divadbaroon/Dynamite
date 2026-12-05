import { memo } from 'react'
import { BookOpen } from 'lucide-react'
import { InfoTooltip } from "@/components/ui/info-tooltip"

const HeaderComponent = () => (
  <div className="flex flex-shrink-0 items-center gap-2.5 px-4 pb-3 pt-4 sm:px-5">
    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
      <BookOpen className="h-4 w-4" />
    </span>
    <h2 className="text-base font-semibold text-slate-900">Discussion Guide</h2>
    <InfoTooltip text="Key points here are generated automatically from your group's conversation - nothing to fill in by hand. They update as you talk, and you can edit or delete individual points before submitting at the end." />
  </div>
);

HeaderComponent.displayName = 'Header';
export const Header = memo(HeaderComponent);
