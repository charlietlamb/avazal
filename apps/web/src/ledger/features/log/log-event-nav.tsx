import type { ReactNode } from "react";
import { EventPaneContext } from "@/ledger/features/event/event-pane-context";
import { navEvents } from "@/ledger/features/log/group-events";
import { useLogRows } from "@/ledger/features/log/log-runs-context";
import {
  useLogSearch,
  useOpenEvent,
} from "@/ledger/features/log/use-log-search";

export function LogEventNav({ children }: { readonly children: ReactNode }) {
  const { search } = useLogSearch();
  const events = navEvents(useLogRows().rows, search.open);
  const open = useOpenEvent();
  return (
    <EventPaneContext value={{ events, open }}>{children}</EventPaneContext>
  );
}
