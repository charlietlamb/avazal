import type { InboxMailbox, InboxPage } from "@avazal/schema/mail";
import type {
  SmartLabel,
  Tab,
  TabCounts,
  ThreadDetail,
} from "@avazal/schema/mail-ai";
import type { FixtureState } from "@/components/dev/dev-states";
import { FIXTURE_LABELS } from "@/components/dev/label-fixtures";
import { ACCOUNT_ID } from "@/components/dev/mail-fixture-builders";
import {
  applyEdits,
  type FixtureEdits,
} from "@/components/dev/mail-fixture-edits";
import { CORPUS } from "@/components/dev/mail-fixtures-corpus";
import { DRAFTING } from "@/components/dev/mail-fixtures-drafting";
import {
  OTHER,
  UPDATES,
  WAITING,
} from "@/components/dev/mail-fixtures-elsewhere";
import { NEEDS_REPLY } from "@/components/dev/mail-fixtures-needs-reply";
import { STRESS } from "@/components/dev/mail-fixtures-stress";
import type { InboxState, ThreadState } from "@/mail/mail-state";
import { type MailView, matchView } from "@/mail/mail-view";
import { draftsToReview, hasDraftToReview } from "@/mail/reader-intro";

const FIXTURE_FAILURE = new TypeError("Failed to fetch");

const DETAILS: readonly ThreadDetail[] = [
  ...NEEDS_REPLY,
  ...DRAFTING,
  ...WAITING,
  ...UPDATES,
  ...OTHER,
];

const mailbox = (
  status: string,
  sorting: InboxMailbox["sorting"] = null
): InboxMailbox => ({
  id: ACCOUNT_ID,
  email: "charlie@avazal.com",
  status,
  statusReason: null,
  sorting,
});

const SETS: Partial<Record<FixtureState, readonly ThreadDetail[]>> = {
  stress: STRESS,
  corpus: CORPUS,
};

const detailsFor = (state: FixtureState) => SETS[state] ?? DETAILS;

export const fixtureDetails = (
  edits: FixtureEdits,
  state: FixtureState = "default"
) => detailsFor(state).map((detail) => applyEdits(detail, edits));

const listed = (edits: FixtureEdits, state: FixtureState = "default") =>
  fixtureDetails(edits, state).filter(
    (detail) =>
      detail.sender.override?._tag !== "SkipInbox" &&
      !edits.archived.has(detail.thread.id)
  );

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

const isUnread = (detail: ThreadDetail) => detail.thread.unread;

const inView = (view: MailView) => (detail: ThreadDetail) =>
  matchView(view, {
    tab: (tab) => detail.thread.tab === tab,
    label: (label) => detail.thread.labels.includes(label),
    folder: () => hasDraftToReview(detail.thread),
    scheduled: () => false,
  });

const pageFor = (
  view: MailView,
  details: readonly ThreadDetail[],
  mailboxes: readonly InboxMailbox[],
  labels: readonly SmartLabel[] = FIXTURE_LABELS
): InboxPage => ({
  mailboxes,
  threads: details.filter(inView(view)).map((detail) => detail.thread),
  counts: countsOf(details),
  unreadCounts: countsOf(details.filter(isUnread)),
  labels,
  labelCounts: labelCountsOf(details, labels),
  labelUnreadCounts: labelCountsOf(details.filter(isUnread), labels),
  drafts: draftsToReview(details.map((detail) => detail.thread)),
  rescue: 0,
});

const withoutLabel = (detail: ThreadDetail): ThreadDetail => ({
  ...detail,
  thread: { ...detail.thread, labels: [] },
  sender: { ...detail.sender, labelOverrides: [] },
});

const withoutLabels = (details: readonly ThreadDetail[]) =>
  details.map(withoutLabel);

export const fixtureInbox = (
  state: FixtureState,
  view: MailView,
  edits: FixtureEdits
): InboxState => {
  switch (state) {
    case "loading":
      return { status: "loading" };
    case "error":
      return { status: "error", error: FIXTURE_FAILURE };
    case "empty":
      return {
        status: "ready",
        pending: false,
        page: pageFor(view, [], [mailbox("Live")]),
      };
    case "disconnected":
      return { status: "ready", pending: false, page: pageFor(view, [], []) };
    case "no-labels":
      return {
        status: "ready",
        pending: false,
        page: pageFor(
          view,
          withoutLabels(listed(edits)),
          [mailbox("Live")],
          []
        ),
      };
    case "importing":
      return {
        status: "ready",
        pending: false,
        page: pageFor(view, listed(edits).slice(0, 3), [
          mailbox("Backfilling"),
        ]),
      };
    case "sorting":
      return {
        status: "ready",
        pending: false,
        page: pageFor(view, listed(edits, "default"), [
          mailbox("Backfilling", { sorted: 1240, total: 2000 }),
        ]),
      };
    case "reconnect":
      return {
        status: "ready",
        pending: false,
        page: pageFor(view, listed(edits), [mailbox("ReauthRequired")]),
      };
    default:
      return {
        status: "ready",
        pending: false,
        page: pageFor(view, listed(edits, state), [mailbox("Live")]),
      };
  }
};

export const fixtureThread = (
  state: FixtureState,
  threadId: string | null,
  edits: FixtureEdits
): ThreadState => {
  if (threadId === null) {
    return { status: "closed" };
  }
  const detail = detailsFor(state).find(
    (candidate) => candidate.thread.id === threadId
  );
  if (state === "thread-loading") {
    return { status: "loading", row: detail?.thread ?? null };
  }
  if (state === "thread-error") {
    return {
      status: "error",
      error: FIXTURE_FAILURE,
      row: detail?.thread ?? null,
    };
  }
  if (state === "thread-missing" || !detail) {
    return { status: "missing" };
  }
  const edited = applyEdits(detail, edits);
  return {
    status: "ready",
    detail: state === "no-labels" ? withoutLabel(edited) : edited,
  };
};
