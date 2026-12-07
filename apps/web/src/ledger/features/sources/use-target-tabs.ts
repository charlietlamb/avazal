import { useSuspenseQueries } from "@tanstack/react-query";
import { useState } from "react";
import type { ConnectionSource } from "@/ledger/api/contract/source";
import {
  type Editing,
  TAB_LABEL,
  tabDetail,
  targetTabsOf,
} from "@/ledger/features/sources/target-tabs";
import { useManager } from "@/ledger/features/sources/use-manager";
import { targetsOptions } from "@/ledger/queries/target-queries";

export function useTargetTabs(source: ConnectionSource, opened: Editing) {
  const tabs = targetTabsOf(source, useManager());
  const [tab, select] = useState(opened);
  const connected = tabs.filter((each) => each.connected);
  const picked = useSuspenseQueries({
    queries: connected.map(({ value }) =>
      targetsOptions(source.id, value === "organization")
    ),
    combine: (results) =>
      new Map(
        results.map(({ data }, at) => [
          connected[at]?.value,
          data.filter(({ recorded }) => recorded).length,
        ])
      ),
  });
  const options = tabs.map((each) => ({
    value: each.value,
    label: TAB_LABEL[each.value],
    detail: tabDetail(each, picked.get(each.value) ?? 0),
  }));
  return { options, select, tab, tabs };
}
