import { MissingProvider } from "@avazal/ui/lib/missing-provider";
import { createContext, use } from "react";
import type { LogItem } from "@/ledger/features/log/group-events";
import { openRuns } from "@/ledger/features/log/group-events";
import { useLogItems } from "@/ledger/features/log/use-log-events";
import type { OpenRuns } from "@/ledger/features/timeline/use-open-runs";

export const LogRunsContext = createContext<OpenRuns | undefined>(undefined);

export function useLogRuns() {
  const runs = use(LogRunsContext);
  if (runs === undefined) {
    throw new MissingProvider({
      provider: "LogRunsContext",
      message: "useLogRuns needs a LogRunsContext",
    });
  }
  return runs;
}

export function useLogRows() {
  const query = useLogItems();
  const { isOpen } = useLogRuns();
  const rows: LogItem[] = openRuns(query.data, isOpen);
  return { query, rows };
}
