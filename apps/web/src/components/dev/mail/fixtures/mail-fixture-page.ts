import type {
  SmartLabel,
  Tab,
  TabCounts,
  ThreadDetail,
} from "@avazal/schema/mail/ai";
import type { InboxMailbox, InboxPage } from "@avazal/schema/mail/api/inbox";
import { ACCOUNT_ID } from "@/components/dev/mail/fixtures/mail-fixture-builders";
import { draftsToReview, hasDraftToReview } from "@/mail/reader/reader-intro";
import type { ThreadState } from "@/mail/state/mail-state";
import { type MailView, matchView } from "@/mail/state/mail-view";

const countsOf = (details: readonly ThreadDetail[]): TabCounts => {
  const count = (tab: Tab) =>
    details.filter((detail) => detail.thread.tab === tab).length;
  return {
    needs_reply: count("needs_reply"),
    waiting: count("waiting"),
    updates: count("updates"),
    other: count("other"),
  };
};

const labelCountsOf = (
  details: readonly ThreadDetail[],
  labels: readonly SmartLabel[]
) =>
  Object.fromEntries(
    labels.map((label) => [
      label.id,
      details.filter((detail) => detail.thread.labels.includes(label.id))
        .length,
    ])
  );

const inView = (view: MailView) => (detail: ThreadDetail) =>
  matchView(view, {
    tab: (tab) => tab === "all" || detail.thread.tab === tab,
    label: (label) => detail.thread.labels.includes(label),
    folder: (folder) => folder === "drafts" && hasDraftToReview(detail.thread),
    scheduled: () => false,
  });

const isRescueView = (view: MailView) =>
  matchView(view, {
    tab: () => false,
    label: () => false,
    folder: (folder) => folder === "rescue",
    scheduled: () => false,
  });

export const fixtureMailbox = (
  status: string,
  sorting: InboxMailbox["sorting"] = null
): InboxMailbox => ({
  id: ACCOUNT_ID,
  email: "charlie@avazal.com",
  status,
  statusReason: null,
  sorting,
});

interface PageSources {
  readonly composeDrafts?: number;
  readonly labels: readonly SmartLabel[];
  readonly mailboxes: readonly InboxMailbox[];
  readonly rescue?: readonly ThreadDetail[];
}

export const pageFor = (
  view: MailView,
  details: readonly ThreadDetail[],
  { composeDrafts = 0, labels, mailboxes, rescue = [] }: PageSources
): InboxPage => {
  const unread = details.filter((detail) => detail.thread.unread);
  return {
    mailboxes,
    threads: (isRescueView(view) ? rescue : details.filter(inView(view))).map(
      (detail) => detail.thread
    ),
    counts: countsOf(details),
    unreadCounts: countsOf(unread),
    labels,
    labelCounts: labelCountsOf(details, labels),
    labelUnreadCounts: labelCountsOf(unread, labels),
    drafts:
      draftsToReview(details.map((detail) => detail.thread)) + composeDrafts,
    rescue: rescue.length,
  };
};

export type ThreadMode = "error" | "loading" | "ready";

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
  return ready === undefined
    ? { status: "missing" }
    : { status: "ready", detail: ready };
};
