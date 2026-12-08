import { Schema } from "effect";
import { TabCounts, ThreadDetail, ThreadRow } from "../ai";
import { MailAccountWireId } from "../wire-ids";

export const SortProgress = Schema.Struct({
  sorted: Schema.Number,
  total: Schema.Number,
});
export type SortProgress = typeof SortProgress.Type;

export const MailProviderId = Schema.Literal("gmail", "sandbox");

export const InboxMailbox = Schema.Struct({
  id: MailAccountWireId.annotations({
    description: "A connected mailbox, the id from mailboxes_list.",
  }),
  email: Schema.NullOr(Schema.String),
  status: Schema.String,
  statusReason: Schema.NullOr(Schema.String),
  sorting: Schema.NullOr(SortProgress),
  needsReply: Schema.optionalWith(Schema.Number, { default: () => 0 }),
});
export type InboxMailbox = typeof InboxMailbox.Type;

export const InboxPage = Schema.Struct({
  mailboxes: Schema.Array(InboxMailbox),
  threads: Schema.Array(ThreadRow),
  counts: TabCounts,
  unreadCounts: TabCounts,
  drafts: Schema.Number,
});
export type InboxPage = typeof InboxPage.Type;

export const THREAD_DETAILS_LIMIT = 25;

export const ThreadDetails = Schema.Array(ThreadDetail);
export type ThreadDetails = typeof ThreadDetails.Type;

export const ThreadKey = Schema.Struct({
  lastMessageAt: Schema.Date,
  id: Schema.String.annotations({
    description: "An email thread. From threads_list or inbox_next.",
  }),
});
export type ThreadKey = typeof ThreadKey.Type;
