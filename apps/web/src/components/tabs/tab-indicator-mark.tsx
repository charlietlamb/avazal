import { CountBadge } from "@avazal/ui/components/count-badge";
import { UnreadDot } from "@avazal/ui/components/unread-dot";
import type { TabIndicator } from "@/tabs/tab-indicator";

export function TabIndicatorMark({
  indicator,
}: {
  readonly indicator: TabIndicator | null;
}) {
  if (indicator === null) {
    return null;
  }
  if (indicator.kind === "count") {
    return <CountBadge count={indicator.count} />;
  }
  return <UnreadDot />;
}
