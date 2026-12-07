import {
  mutationOptions,
  type QueryClient,
  queryOptions,
} from "@tanstack/react-query";
import type {
  ServerInput,
  ServerOutput,
} from "@/ledger/api/contract/server-operations";
import { ledger } from "@/ledger/api/ledger";
import { UNAVAILABLE_INLINE } from "@/ledger/api/ledger-error";
import { membersById } from "@/ledger/queries/compose-chain";
import { composeInboxItem } from "@/ledger/queries/compose-inbox";
import { composeInboxDetail } from "@/ledger/queries/compose-inbox-detail";
import { membersOptions } from "@/ledger/queries/settings-queries";

export const INBOX_GROUPS = ["needsYou", "waiting"] as const;

export type InboxGroup = (typeof INBOX_GROUPS)[number];
export type InboxMark = ServerInput<"inbox.mark">;

export interface InboxMarked {
  readonly group: InboxGroup;
  readonly input: InboxMark;
}

const INBOX_LIMIT = 100;

export const inboxKeys = {
  all: ["ledger", "inbox"] as const,
  counts: () => [...inboxKeys.all, "counts"] as const,
  lists: () => [...inboxKeys.all, "list"] as const,
  list: (group: InboxGroup) => [...inboxKeys.lists(), group] as const,
  detail: (ask: string) => [...inboxKeys.all, "detail", ask] as const,
};

const people = async (client: QueryClient) =>
  membersById(await client.ensureQueryData(membersOptions()));

export const inboxCountsOptions = () =>
  queryOptions({
    queryKey: inboxKeys.counts(),
    queryFn: () => ledger("inbox.counts", {}),
    staleTime: 30_000,
  });

type InboxItems = ServerOutput<"inbox.list">["items"];

const allItems = async (
  group: InboxGroup,
  cursor?: string
): Promise<InboxItems> => {
  const page = await ledger("inbox.list", {
    group,
    cursor,
    limit: INBOX_LIMIT,
  });
  return page.nextCursor === null
    ? page.items
    : [...page.items, ...(await allItems(group, page.nextCursor))];
};

export const inboxListOptions = (group: InboxGroup) =>
  queryOptions({
    queryKey: inboxKeys.list(group),
    queryFn: async ({ client }) => {
      const [items, known] = await Promise.all([
        allItems(group),
        people(client),
      ]);
      return items.map((item) => composeInboxItem(item, known));
    },
  });

const chainOf = (id: string | undefined) =>
  id === undefined
    ? undefined
    : ledger("work.get", { ref: id, format: "detailed" }).catch(
        () => undefined
      );

export const inboxItemOptions = (ask: string) =>
  queryOptions({
    queryKey: inboxKeys.detail(ask),
    meta: UNAVAILABLE_INLINE,
    queryFn: async ({ client }) => {
      const [detail, known] = await Promise.all([
        ledger("inbox.get", { ask }),
        people(client),
      ]);
      return composeInboxDetail(
        detail,
        await chainOf(detail.item.chain?.id),
        known
      );
    },
  });

export const markMutation = () =>
  mutationOptions({
    mutationKey: [...inboxKeys.all, "mark"],
    meta: { inlineErrors: true },
    mutationFn: ({ input }: InboxMarked) => ledger("inbox.mark", input),
  });

export const unmarkMutation = () =>
  mutationOptions({
    mutationKey: [...inboxKeys.all, "unmark"],
    mutationFn: (ask: string) => ledger("inbox.unmark", { ask }),
  });

export const seenMutation = () =>
  mutationOptions({
    mutationKey: [...inboxKeys.all, "seen"],
    mutationFn: (ask: string) => ledger("inbox.seen", { asks: [ask] }),
  });
