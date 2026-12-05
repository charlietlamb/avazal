import {
  Segmented,
  type SegmentedOption,
} from "@/ledger/components/controls/segmented";
import type { LogView } from "@/ledger/features/log/log-search";
import { useLogSearch } from "@/ledger/features/log/use-log-search";

const VIEWS: readonly SegmentedOption<LogView>[] = [
  { value: "events", label: "Events" },
  { value: "chains", label: "Chains" },
];

export function LogViewToggle() {
  const { search, update } = useLogSearch();
  return (
    <Segmented
      aria-label="Group the log"
      onValueChange={(view) =>
        update({ view: view === "events" ? undefined : view })
      }
      options={VIEWS}
      value={search.view ?? "events"}
    />
  );
}
