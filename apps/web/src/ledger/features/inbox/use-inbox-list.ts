import { useSuspenseQueries } from "@tanstack/react-query";
import { useInboxSearch } from "@/ledger/features/inbox/use-inbox-search";
import { useKeyMap } from "@/ledger/lib/use-key-map";
import type { InboxView } from "@/ledger/queries/compose-inbox";
import {
  INBOX_GROUPS,
  type InboxGroup,
  inboxListOptions,
} from "@/ledger/queries/inbox-queries";

export interface InboxListGroup {
  readonly group: InboxGroup;
  readonly views: readonly InboxView[];
}

export function useInboxList() {
  const { open, select } = useInboxSearch();
  const results = useSuspenseQueries({
    queries: INBOX_GROUPS.map((group) => inboxListOptions(group)),
  });
  const groups: InboxListGroup[] = INBOX_GROUPS.map((group, index) => ({
    group,
    views: results[index]?.data ?? [],
  })).filter(({ views }) => views.length > 0);
  const order = groups.flatMap(({ views }) =>
    views.map(({ item }) => item.ask)
  );
  const move = (step: number) => {
    const next = order[open === undefined ? 0 : order.indexOf(open) + step];
    if (next !== undefined) {
      select(next);
    }
  };
  useKeyMap({ j: () => move(1), k: () => move(-1) });
  return { groups, open };
}
