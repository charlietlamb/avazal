import { type ThreadAction, ThreadDetail } from "@avazal/schema/mail/ai";
import { InboxPage, ThreadDetails } from "@avazal/schema/mail/api/inbox";
import { Schema } from "effect";
import { jsonBody, request } from "@/lib/network/api";
import { DEFAULT_TAB } from "@/mail/inbox/tabs";
import { type MailView, mailboxOf, matchView } from "@/mail/state/mail-view";

const decodeInboxPage = Schema.decodeUnknownSync(InboxPage);
const decodeThreadDetail = Schema.decodeUnknownSync(ThreadDetail);

const viewParam = (view: MailView): [string, string] =>
  matchView<[string, string]>(view, {
    tab: (tab) => ["tab", tab],
    folder: (folder) => ["folder", folder],
    scheduled: () => ["tab", DEFAULT_TAB],
  });

const mailboxParam = (view: MailView): [string, string][] => {
  const mailbox = mailboxOf(view);
  return mailbox === undefined ? [] : [["mailbox", mailbox]];
};

export const fetchInboxPage = async (
  view: MailView,
  limit: number,
  signal?: AbortSignal
) => {
  const params = new URLSearchParams([
    viewParam(view),
    ...mailboxParam(view),
    ["limit", String(limit)],
  ]);
  const response = await request(`/v1/mail/threads?${params}`, { signal });
  return decodeInboxPage(await response.json());
};

export const fetchThreadDetail = async (
  threadId: string,
  signal?: AbortSignal
) => {
  const response = await request(
    `/v1/mail/threads/${encodeURIComponent(threadId)}`,
    { signal }
  );
  return decodeThreadDetail(await response.json());
};

const decodeThreadDetails = Schema.decodeUnknownSync(ThreadDetails);

export const fetchThreadDetails = async (
  threadIds: readonly string[],
  signal?: AbortSignal
) => {
  const params = new URLSearchParams({ ids: threadIds.join(",") });
  const response = await request(`/v1/mail/thread-details?${params}`, {
    signal,
  });
  return decodeThreadDetails(await response.json());
};

export const actOnThread = async ({
  threadId,
  action,
}: {
  readonly threadId: string;
  readonly action: ThreadAction;
}) => {
  await request(
    `/v1/mail/threads/${encodeURIComponent(threadId)}/actions`,
    jsonBody("POST", { action })
  );
};
