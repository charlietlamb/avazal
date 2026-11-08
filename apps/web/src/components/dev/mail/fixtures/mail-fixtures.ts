import type { SmartLabel, ThreadDetail } from "@avazal/schema/mail/ai";
import type { InboxMailbox } from "@avazal/schema/mail/api/inbox";
import type { FixtureState } from "@/components/dev/dev-states";
import {
  applyEdits,
  type FixtureEdits,
} from "@/components/dev/mail/fixtures/mail-fixture-edits";
import {
  pageFor as fixturePage,
  fixtureMailbox as mailbox,
  type ThreadMode,
  threadState,
} from "@/components/dev/mail/fixtures/mail-fixture-page";
import { CORPUS } from "@/components/dev/mail/fixtures/mail-fixtures-corpus";
import { DRAFTING } from "@/components/dev/mail/fixtures/mail-fixtures-drafting";
import {
  OTHER,
  UPDATES,
  WAITING,
} from "@/components/dev/mail/fixtures/mail-fixtures-elsewhere";
import { NEEDS_REPLY } from "@/components/dev/mail/fixtures/mail-fixtures-needs-reply";
import { STRESS } from "@/components/dev/mail/fixtures/mail-fixtures-stress";
import { FIXTURE_LABELS } from "@/components/dev/settings/label-fixtures";
import type { InboxState, ThreadState } from "@/mail/state/mail-state";
import type { MailView } from "@/mail/state/mail-view";

const FIXTURE_FAILURE = new TypeError("Failed to fetch");

const DETAILS: readonly ThreadDetail[] = [
  ...NEEDS_REPLY,
  ...DRAFTING,
  ...WAITING,
  ...UPDATES,
  ...OTHER,
];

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

const pageFor = (
  view: MailView,
  details: readonly ThreadDetail[],
  mailboxes: readonly InboxMailbox[],
  labels: readonly SmartLabel[] = FIXTURE_LABELS
) => fixturePage(view, details, { labels, mailboxes });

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

const THREAD_MODES: Partial<Record<FixtureState, ThreadMode>> = {
  "thread-loading": "loading",
  "thread-error": "error",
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
  const edited =
    detail === undefined || state === "thread-missing"
      ? undefined
      : applyEdits(detail, edits);
  return threadState(
    THREAD_MODES[state] ?? "ready",
    FIXTURE_FAILURE,
    detail,
    edited !== undefined && state === "no-labels"
      ? withoutLabel(edited)
      : edited
  );
};
