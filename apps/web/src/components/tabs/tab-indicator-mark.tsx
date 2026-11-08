import { Badge } from "@avazal/ui/components/badge/badge";
import type { TabIndicator } from "@/tabs/bar/tab-indicator";

export function TabIndicatorMark({
  indicator,
}: {
  readonly indicator: TabIndicator | null;
}) {
  if (indicator === null) {
    return null;
  }
  if (indicator.kind === "count") {
    return <Badge variant="count">{indicator.count}</Badge>;
  }
  return <Badge variant="dot" />;
}
