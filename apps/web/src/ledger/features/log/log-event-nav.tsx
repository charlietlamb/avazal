import type { ReactNode } from "react";
import { EventPaneContext } from "@/ledger/features/event/event-pane-context";
import { useLogItems } from "@/ledger/features/log/use-log-events";
import { useOpenEvent } from "@/ledger/features/log/use-log-search";

export function LogEventNav({ children }: { readonly children: ReactNode }) {
  const events = useLogItems().data.flatMap((item) =>
    item.kind === "event" ? [item.event] : []
  );
  const open = useOpenEvent();
  return (
    <EventPaneContext value={{ events, open }}>{children}</EventPaneContext>
  );
}
