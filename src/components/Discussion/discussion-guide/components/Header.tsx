import { memo } from 'react'
import { CardHeader, CardTitle } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { InfoTooltip } from "@/components/ui/info-tooltip"

const HeaderComponent = () => (
  <CardHeader className="flex-shrink-0 space-y-2">
    <CardTitle className="text-2xl font-bold text-center flex items-center justify-center gap-2">
      Discussion Guide
      <InfoTooltip text="Key points here are generated automatically from your group's conversation - nothing to fill in by hand. They update as you talk, and you can edit or delete individual points before submitting at the end." />
    </CardTitle>
    <Separator />
  </CardHeader>
);

HeaderComponent.displayName = 'Header';
export const Header = memo(HeaderComponent);