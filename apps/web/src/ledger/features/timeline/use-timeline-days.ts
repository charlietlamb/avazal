import type { EventView } from "@/ledger/api/contract/event";
import type { TimelineEntry } from "@/ledger/features/timeline/collapse-events";
import {
  type TimelineDay,
  timelineDays,
} from "@/ledger/features/timeline/timeline-days";
import { useExpandedRuns } from "@/ledger/features/timeline/use-expanded-runs";

export function useTimelineDays(collapsed: readonly TimelineEntry[]): {
  readonly days: readonly TimelineDay[];
  readonly expand: (run: readonly EventView[]) => void;
} {
  const { entries, expand } = useExpandedRuns(collapsed);
  return { days: timelineDays(entries), expand };
}
