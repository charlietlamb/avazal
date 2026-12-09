import { useSuspenseQueries } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  groupByTier,
  type InboxTierGroup,
} from "@/ledger/features/inbox/inbox-tier";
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

const useTierDisclosure = (
  group: InboxTierGroup | undefined,
  open: string | undefined
) => {
  const selected = group?.views.some(({ item }) => item.ask === open)
    ? open
    : undefined;
  const [disclosure, setDisclosure] = useState<true | string>();
  if (typeof disclosure === "string" && disclosure !== selected) {
    setDisclosure(undefined);
  }
  const expanded =
    disclosure === true || (selected !== undefined && selected !== disclosure);
  return {
    expanded,
    onToggle: () => setDisclosure(expanded ? selected : true),
  };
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
  const disclosures = {
    later: useTierDisclosure(
      tiers.find(({ tier }) => tier === "later"),
      open
    ),
    cleared: useTierDisclosure(
      tiers.find(({ tier }) => tier === "cleared"),
      open
    ),
    now: undefined,
    next: undefined,
  };
  const order = tiers
    .filter(({ tier }) => disclosures[tier]?.expanded ?? true)
    .flatMap(({ views }) => views.map(({ item }) => item.ask));
  const move = (step: number) => {
    const current = open === undefined ? -1 : order.indexOf(open);
    const next =
      current === -1 ? order.at(step === 1 ? 0 : -1) : order[current + step];
    if (next !== undefined) {
      select(next);
    }
  };
  useKeyMap({ j: () => move(1), k: () => move(-1) });
  return { tiers, open, disclosures };
}
