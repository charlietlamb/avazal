import { useState } from "react";
import type { EventView } from "@/ledger/api/contract/event";

export type Run = readonly EventView[];

export function useOpenRuns() {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  return {
    isOpen: (run: Run) => run.some(({ id }) => open.has(id)),
    toggle: (run: Run) =>
      setOpen((previous) => {
        const ids = run.map(({ id }) => id);
        const next = new Set(previous);
        if (ids.some((id) => previous.has(id))) {
          for (const id of ids) {
            next.delete(id);
          }
        } else {
          for (const id of ids) {
            next.add(id);
          }
        }
        return next;
      }),
  };
}

export type OpenRuns = ReturnType<typeof useOpenRuns>;
