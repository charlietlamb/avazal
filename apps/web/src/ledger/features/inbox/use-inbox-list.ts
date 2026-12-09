import { useSuspenseQueries } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { groupByTier } from "@/ledger/features/inbox/inbox-tier";
import { useInboxSearch } from "@/ledger/features/inbox/use-inbox-search";
import { useKeyMap } from "@/ledger/lib/use-key-map";
import { INBOX_GROUPS, inboxListOptions } from "@/ledger/queries/inbox-queries";

const useDayRollover = () => {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const midnight = new Date(now);
    midnight.setHours(24, 0, 0, 0);
    const timer = setTimeout(
      () => setNow(Date.now()),
      midnight.getTime() - Date.now()
    );
    return () => clearTimeout(timer);
  }, [now]);
};

export function useInboxList() {
  const { open, select } = useInboxSearch();
  const results = useSuspenseQueries({
    queries: INBOX_GROUPS.map((group) => inboxListOptions(group)),
  });
  useDayRollover();
  const tiers = groupByTier(
    results.flatMap(({ data }) => data),
    Date.now()
  );
  const later = tiers.find(({ tier }) => tier === "later");
  const [expanded, setExpanded] = useState(false);
  const laterOpen =
    expanded || (later?.views.some(({ item }) => item.ask === open) ?? false);
  const order = tiers
    .filter(({ tier }) => tier !== "later" || laterOpen)
    .flatMap(({ views }) => views.map(({ item }) => item.ask));
  const move = (step: number) => {
    const next = order[open === undefined ? 0 : order.indexOf(open) + step];
    if (next !== undefined) {
      select(next);
    }
  };
  useKeyMap({ j: () => move(1), k: () => move(-1) });
  return {
    tiers,
    open,
    laterOpen,
    toggleLater: () => setExpanded(!laterOpen),
  };
}
