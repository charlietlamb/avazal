import { MissingProvider } from "@avazal/ui/lib/missing-provider";
import { createContext, use } from "react";
import type { EventView } from "@/ledger/api/contract/event";

export interface EventPaneNav {
  readonly chainId?: string;
  readonly events: readonly EventView[];
  readonly open: (id: string | undefined) => void;
  readonly openId?: string;
}

export const EventPaneContext = createContext<EventPaneNav | undefined>(
  undefined
);

export function useEventPaneNav() {
  const nav = use(EventPaneContext);
  if (nav === undefined) {
    throw new MissingProvider({
      provider: "EventPaneContext",
      message: "useEventPaneNav needs an EventPaneContext",
    });
  }
  return nav;
}
