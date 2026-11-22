import type { ComposeDraftId } from "@avazal/schema/mail/ai";
import type { InboxPage } from "@avazal/schema/mail/api/inbox";
import {
  type Query,
  type QueryCache,
  type QueryClient,
  queryOptions,
  skipToken,
} from "@tanstack/react-query";
import { polled, STREAMED } from "@/data/policy";
import { type ErrorMeta, INLINE_ERRORS } from "@/errors/error-policy";
import {
  fetchComposeDraft,
  fetchComposeSenders,
  listComposeDrafts,
} from "@/mail/api/compose-api";
import { fetchInboxPage, fetchThreadDetail } from "@/mail/api/mail-api";
import { fetchDraftMeeting } from "@/mail/api/meetings-api";
import { listScheduledSends } from "@/mail/api/outbox-api";
import { isImporting } from "@/mail/data/mailbox-status";
import { inboxLimit } from "@/mail/inbox/inbox-limits";
import type { MailView } from "@/mail/state/mail-view";

const MISSING_INLINE: ErrorMeta = { inlineErrors: ["NotFound"] };
const SENDERS_STALE_MS = 5 * 60_000;
const SCHEDULED_STALE_MS = 30_000;
const IMPORT_POLL_MS = 2000;

const importing = (page: InboxPage | undefined) =>
  page?.mailboxes.some(
    (mailbox) => isImporting(mailbox) || mailbox.sorting !== null
  ) ?? false;

const MAIL_KEY = ["mail"] as const;

export const INBOX_KEY = [...MAIL_KEY, "inbox"] as const;
export const isMailKey = (key: readonly unknown[]) => key[0] === MAIL_KEY[0];
export const inboxQueries = (cache: QueryCache) =>
  cache.findAll({ queryKey: INBOX_KEY }) as Query<InboxPage>[];
export const THREAD_ACTION_KEY = [...MAIL_KEY, "thread-action"] as const;
const THREAD_KEY = [...MAIL_KEY, "thread"] as const;

export const inboxQuery = (view: MailView) =>
  queryOptions({
    queryKey: [...INBOX_KEY, view],
    queryFn: ({ signal }) => fetchInboxPage(view, inboxLimit(view), signal),
    ...STREAMED,
    refetchInterval: (query) =>
      importing(query.state.data) ? IMPORT_POLL_MS : false,
  });

export const threadQuery = (threadId: string | null) =>
  queryOptions({
    queryKey: [...THREAD_KEY, threadId],
    queryFn: threadId
      ? ({ signal }) => fetchThreadDetail(threadId, signal)
      : skipToken,
    ...STREAMED,
    meta: MISSING_INLINE,
  });

export const draftMeetingQuery = (draftId: string) =>
  queryOptions({
    queryKey: [...MAIL_KEY, "meeting", draftId],
    queryFn: ({ signal }) => fetchDraftMeeting(draftId, signal),
    meta: MISSING_INLINE,
  });

const COMPOSE_KEY = [...MAIL_KEY, "compose"] as const;

export const composeListQuery = (enabled: boolean) =>
  queryOptions({
    queryKey: COMPOSE_KEY,
    queryFn: ({ signal }) => listComposeDrafts(signal),
    enabled,
  });

export const composeQuery = (id: ComposeDraftId) =>
  queryOptions({
    queryKey: [...COMPOSE_KEY, id],
    queryFn: ({ signal }) => fetchComposeDraft(id, signal),
    meta: MISSING_INLINE,
  });

export const composeSendersQuery = (accountId: string | undefined) =>
  queryOptions({
    queryKey: ["send-as", accountId ?? "default"],
    queryFn: ({ signal }) => fetchComposeSenders(accountId, signal),
    ...polled(SENDERS_STALE_MS),
    meta: INLINE_ERRORS,
  });

export const SCHEDULED_KEY = [...MAIL_KEY, "scheduled"] as const;

export const scheduledQuery = () =>
  queryOptions({
    queryKey: SCHEDULED_KEY,
    queryFn: ({ signal }) => listScheduledSends(signal),
    ...polled(SCHEDULED_STALE_MS),
  });

export type MailScope = ReadonlySet<string> | "all";

export const widenScope = (left: MailScope, right: MailScope): MailScope =>
  left === "all" || right === "all" ? "all" : new Set([...left, ...right]);

const isThreadKey = (key: readonly unknown[]) =>
  isMailKey(key) && key[1] === THREAD_KEY[1];

export const isResumableMailKey = (key: readonly unknown[]) =>
  isThreadKey(key) || (isMailKey(key) && key[1] === INBOX_KEY[1]);

export const refreshMail = (
  queryClient: QueryClient,
  olderThan = Number.POSITIVE_INFINITY,
  threads: MailScope = "all"
) =>
  queryClient.invalidateQueries({
    queryKey: MAIL_KEY,
    predicate: ({ queryKey, state }) =>
      state.dataUpdatedAt < olderThan &&
      (threads === "all" ||
        !isThreadKey(queryKey) ||
        threads.has(String(queryKey[2]))),
  });
