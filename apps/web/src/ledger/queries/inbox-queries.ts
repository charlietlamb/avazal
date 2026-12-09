import { mutationOptions, queryOptions } from "@tanstack/react-query";
import type {
  ServerInput,
  ServerOutput,
} from "@/ledger/api/contract/server-operations";
import { ledger } from "@/ledger/api/ledger";
import { UNAVAILABLE_INLINE } from "@/ledger/api/ledger-error";
import { composeInboxItem } from "@/ledger/queries/compose-inbox";
import { composeInboxDetail } from "@/ledger/queries/compose-inbox-detail";
import { peopleById } from "@/ledger/queries/log-people";

export const INBOX_GROUPS = ["needsYou", "waiting", "done"] as const;

export type InboxGroup = (typeof INBOX_GROUPS)[number];
export type InboxMark = ServerInput<"inbox.mark">;

const INBOX_LIMIT = 500;

const MARK_SCOPE = { id: "ledger-inbox-mark" };

export const inboxKeys = {
  all: ["ledger", "inbox"] as const,
  counts: () => [...inboxKeys.all, "counts"] as const,
  lists: () => [...inboxKeys.all, "list"] as const,
  list: (group: InboxGroup) => [...inboxKeys.lists(), group] as const,
  detail: (ask: string) => [...inboxKeys.all, "detail", ask] as const,
  settings: () => ["ledger", "inbox-settings"] as const,
};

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
        peopleById(client),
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
        peopleById(client),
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
    mutationFn: (input: InboxMark) => ledger("inbox.mark", input),
    scope: MARK_SCOPE,
  });

export const unmarkMutation = () =>
  mutationOptions({
    mutationKey: [...inboxKeys.all, "unmark"],
    mutationFn: (ask: string) => ledger("inbox.unmark", { ask }),
    scope: MARK_SCOPE,
  });

export const seenMutation = () =>
  mutationOptions({
    mutationKey: [...inboxKeys.all, "seen"],
    mutationFn: (ask: string) => ledger("inbox.seen", { asks: [ask] }),
  });

export type InboxSettings = ServerOutput<"inbox.settings">;
export type InboxTune = ServerInput<"inbox.tune">;

export const inboxSettingsOptions = () =>
  queryOptions({
    queryKey: inboxKeys.settings(),
    queryFn: () => ledger("inbox.settings", {}),
  });

export const tuneMutation = () =>
  mutationOptions({
    mutationKey: [...inboxKeys.settings(), "tune"],
    mutationFn: (input: InboxTune) => ledger("inbox.tune", input),
  });
