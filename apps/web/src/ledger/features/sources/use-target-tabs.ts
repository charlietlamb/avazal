import { useState } from "react";
import type { ConnectionSource } from "@/ledger/api/contract/source";
import {
  isActive,
  ownsConnection,
} from "@/ledger/features/sources/connection-state";
import type { Editing } from "@/ledger/features/sources/targets-dialog";
import { useManager } from "@/ledger/features/sources/use-manager";

const ORDER: readonly Editing[] = ["personal", "organization"];

export function useTargetTabs(source: ConnectionSource, opened: Editing) {
  const manager = useManager();
  const [picked, setPicked] = useState<Editing>();
  const held = new Set<Editing>([opened]);
  if (source.kind === "slack") {
    if (ownsConnection(source) && isActive(source.status)) {
      held.add("personal");
    }
    if (manager && source.slack.organization) {
      held.add("organization");
    }
  }
  return {
    reset: () => setPicked(undefined),
    select: setPicked,
    tab: picked ?? opened,
    tabs: ORDER.filter((tab) => held.has(tab)),
  };
}
