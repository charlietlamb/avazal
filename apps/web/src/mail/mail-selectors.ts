import type { Contact, Thread, ThreadId } from "@avazal/schema/mail";
import { DateTime, Order } from "effect";
import type { MailState } from "@/mail/mail-state";
import { isSelf, latestMessage } from "@/mail/thread";
import { type Mailbox, type View, type ViewId, viewById } from "@/mail/views";

const inInbox = (thread: Thread) => thread.status._tag === "inbox";

const MAILBOX_MATCHERS: Record<
  Mailbox,
  (thread: Thread, self: Contact) => boolean
> = {
  drafts: (thread) => thread.draft !== undefined,
  reminders: (thread) => thread.status._tag === "reminder",
  sent: (thread, self) =>
    thread.messages.some((message) => isSelf(self, message.from)),
  done: (thread) => thread.status._tag === "done",
};

const matchesView = (view: View, thread: Thread, self: Contact) => {
  switch (view.kind) {
    case "tab":
      return inInbox(thread) && thread.triage === view.triage;
    case "category":
      return inInbox(thread) && thread.category === view.category;
    default:
      return MAILBOX_MATCHERS[view.mailbox](thread, self);
  }
};

const byLatestFirst = Order.reverse(
  Order.mapInput(
    DateTime.Order,
    (thread: Thread) => latestMessage(thread)?.sentAt ?? DateTime.unsafeMake(0)
  )
);

export const threadsForView = (
  state: MailState,
  viewId: ViewId
): readonly Thread[] => {
  const view = viewById(viewId);
  return state.threads
    .filter((thread) => matchesView(view, thread, state.self))
    .toSorted(byLatestFirst);
};

export const threadById = (state: MailState, threadId: ThreadId) =>
  state.threads.find((thread) => thread.id === threadId);

const viewCount = (state: MailState, viewId: ViewId) =>
  threadsForView(state, viewId).length;

const unreadInbound = (thread: Thread, self: Contact) =>
  thread.messages.filter(
    (message) => !(message.read || isSelf(self, message.from))
  ).length;

export interface MailCounts {
  readonly customers: number;
  readonly drafts: number;
  readonly draftsReady: number;
  readonly inbox: number;
  readonly investors: number;
  readonly needsReply: number;
  readonly reminders: number;
  readonly updates: number;
  readonly waiting: number;
}

export const mailCounts = (state: MailState): MailCounts => {
  const needsReply = threadsForView(state, "needs-reply");
  return {
    inbox: needsReply.reduce(
      (total, thread) => total + unreadInbound(thread, state.self),
      0
    ),
    drafts: viewCount(state, "drafts") + state.compose.length,
    reminders: viewCount(state, "reminders"),
    needsReply: needsReply.length,
    waiting: viewCount(state, "waiting"),
    updates: viewCount(state, "updates"),
    investors: viewCount(state, "investors"),
    customers: viewCount(state, "customers"),
    draftsReady: needsReply.filter((thread) => thread.draft).length,
  };
};
