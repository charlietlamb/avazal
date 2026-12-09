import type { Tab, TabCounts, ThreadDetail } from "@avazal/schema/mail/ai";
import type { InboxMailbox, InboxPage } from "@avazal/schema/mail/api/inbox";
import { MailAccountId } from "@avazal/schema/mail/events";
import { ACCOUNT_ID } from "@/components/dev/mail/fixtures/mail-fixture-builders";
import { draftsToReview, hasDraftToReview } from "@/mail/reader/reader-intro";
import type { ThreadState } from "@/mail/state/mail-state";
import { type MailView, mailboxOf, matchView } from "@/mail/state/mail-view";

const WORK_ACCOUNT_ID = MailAccountId.make("macc_work");

const WORK_THREADS: ReadonlySet<string> = new Set([
  "mthr_daniel",
  "mthr_priya",
  "mthr_linear",
]);

export const withMailboxes = (details: readonly ThreadDetail[]) =>
  details.map((detail) =>
    WORK_THREADS.has(detail.thread.id)
      ? { ...detail, thread: { ...detail.thread, accountId: WORK_ACCOUNT_ID } }
      : detail
  );

const countsOf = (details: readonly ThreadDetail[]): TabCounts => {
  const count = (tab: Tab) =>
    details.filter((detail) => detail.thread.tab === tab).length;
  return {
    needs_reply: count("needs_reply"),
    updates: count("updates"),
    other: count("other"),
  };
};

const ownerSentLast = (detail: ThreadDetail) =>
  detail.messages.at(-1)?.fromOwner === true;

const inView = (view: MailView) => (detail: ThreadDetail) =>
  matchView(view, {
    tab: (tab) => tab === "all" || detail.thread.tab === tab,
    folder: (folder) =>
      folder === "sent"
        ? ownerSentLast(detail)
        : hasDraftToReview(detail.thread),
    scheduled: () => false,
  });

const inMailbox = (view: MailView) => (detail: ThreadDetail) => {
  const mailbox = mailboxOf(view);
  return mailbox === undefined || detail.thread.accountId === mailbox;
};

export const fixtureMailbox = (
  status: string,
  sorting: InboxMailbox["sorting"] = null,
  { id = ACCOUNT_ID, email = "charlie@avazal.com" } = {}
): InboxMailbox => ({
  id,
  email,
  status,
  statusReason: null,
  sorting,
  needsReply: 0,
});

export const fixtureMailboxes = (
  status: string,
  sorting: InboxMailbox["sorting"] = null
): readonly InboxMailbox[] => [
  fixtureMailbox(status, sorting),
  fixtureMailbox(status, sorting, {
    id: WORK_ACCOUNT_ID,
    email: "charlie@northwind.vc",
  }),
];

interface PageSources {
  readonly composeDrafts?: number;
  readonly mailboxes: readonly InboxMailbox[];
}

const needsReplyIn = (details: readonly ThreadDetail[], mailbox: string) =>
  details.filter(
    (detail) =>
      detail.thread.tab === "needs_reply" && detail.thread.accountId === mailbox
  ).length;

export const pageFor = (
  view: MailView,
  details: readonly ThreadDetail[],
  { composeDrafts = 0, mailboxes }: PageSources
): InboxPage => {
  const scoped = details.filter(inMailbox(view));
  return {
    mailboxes: mailboxes.map((mailbox) => ({
      ...mailbox,
      needsReply: needsReplyIn(details, mailbox.id),
    })),
    threads: scoped.filter(inView(view)).map((detail) => detail.thread),
    counts: countsOf(scoped),
    unreadCounts: countsOf(scoped.filter((detail) => detail.thread.unread)),
    drafts:
      draftsToReview(scoped.map((detail) => detail.thread)) + composeDrafts,
  };
};

export type ThreadMode = "error" | "loading" | "missing" | "ready";

export const threadState = (
  mode: ThreadMode,
  failure: unknown,
  row: ThreadDetail | undefined,
  ready: ThreadDetail | undefined
): ThreadState => {
  if (mode === "loading") {
    return { status: "loading", row: row?.thread ?? null };
  }
  if (mode === "error") {
    return { status: "error", error: failure, row: row?.thread ?? null };
  }
  return ready === undefined || mode === "missing"
    ? { status: "missing", row: row?.thread ?? null }
    : { status: "ready", detail: ready };
};
