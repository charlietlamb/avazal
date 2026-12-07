import { use } from "react";
import type { EventView } from "@/ledger/api/contract/event";
import { EventPaneContext } from "@/ledger/features/event/event-pane-context";

export function useExpandRun(
  latest: EventView | undefined,
  onExpand: () => void
) {
  const nav = use(EventPaneContext);
  return () => {
    onExpand();
    if (latest) {
      nav?.open(latest.id);
    }
  };
}
