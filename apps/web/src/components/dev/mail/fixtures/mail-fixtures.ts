import type { ThreadDetail } from "@avazal/schema/mail/ai";
import type { InboxMailbox } from "@avazal/schema/mail/api/inbox";
import type { FixtureState } from "@/components/dev/dev-states";
import {
  applyEdits,
  type FixtureEdits,
} from "@/components/dev/mail/fixtures/mail-fixture-edits";
import {
  fixtureMailboxes,
  pageFor as fixturePage,
  fixtureMailbox as mailbox,
  type ThreadMode,
  threadState,
  withMailboxes,
} from "@/components/dev/mail/fixtures/mail-fixture-page";
import { COMPOSE_EDGE_MAILBOXES } from "@/components/dev/mail/fixtures/mail-fixtures-compose-states";
import { CORPUS } from "@/components/dev/mail/fixtures/mail-fixtures-corpus";
import { DRAFTING } from "@/components/dev/mail/fixtures/mail-fixtures-drafting";
import {
  OTHER,
  UPDATES,
} from "@/components/dev/mail/fixtures/mail-fixtures-elsewhere";
import { NEEDS_REPLY } from "@/components/dev/mail/fixtures/mail-fixtures-needs-reply";
import { REPLY_STATE_SETS } from "@/components/dev/mail/fixtures/mail-fixtures-reply-states";
import { STRESS } from "@/components/dev/mail/fixtures/mail-fixtures-stress";
import { THREAD_STATE_SETS } from "@/components/dev/mail/fixtures/mail-fixtures-thread-states";
import type { InboxState, ThreadState } from "@/mail/state/mail-state";
import type { MailView } from "@/mail/state/mail-view";

const FIXTURE_FAILURE = new TypeError("Failed to fetch");

const DETAILS: readonly ThreadDetail[] = withMailboxes([
  ...NEEDS_REPLY,
  ...DRAFTING,
  ...UPDATES,
  ...OTHER,
]);

const SETS: Partial<Record<FixtureState, readonly ThreadDetail[]>> = {
  stress: STRESS,
  corpus: CORPUS,
  ...REPLY_STATE_SETS,
  ...THREAD_STATE_SETS,
};

const detailsFor = (state: FixtureState) => SETS[state] ?? DETAILS;

export const fixtureDetails = (
  edits: FixtureEdits,
  state: FixtureState = "default"
) => detailsFor(state).map((detail) => applyEdits(detail, edits));

const listed = (edits: FixtureEdits, state: FixtureState = "default") =>
  fixtureDetails(edits, state).filter(
    (detail) => !edits.archived.has(detail.thread.id)
  );

const pageFor = (
  view: MailView,
  details: readonly ThreadDetail[],
  mailboxes: readonly InboxMailbox[]
) => fixturePage(view, details, { mailboxes });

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
        page: pageFor(view, [], fixtureMailboxes("Live")),
      };
    case "disconnected":
      return { status: "ready", pending: false, page: pageFor(view, [], []) };
    case "importing":
      return {
        status: "ready",
        pending: false,
        page: pageFor(view, listed(edits).slice(0, 3), [
          mailbox("Backfilling", { sorted: 1240, total: 3100 }),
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
        page: pageFor(
          view,
          listed(edits),
          fixtureMailboxes("Live").map((live, index) =>
            index === 0 ? { ...live, status: "ReauthRequired" } : live
          )
        ),
      };
    case "compose-edge":
      return {
        status: "ready",
        pending: false,
        page: pageFor(view, listed(edits), COMPOSE_EDGE_MAILBOXES),
      };
    default:
      return {
        status: "ready",
        pending: false,
        page: pageFor(view, listed(edits, state), fixtureMailboxes("Live")),
      };
  }
};

const THREAD_MODES: Partial<Record<FixtureState, ThreadMode>> = {
  "thread-loading": "loading",
  "thread-error": "error",
  "thread-missing": "missing",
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
  const edited = detail === undefined ? undefined : applyEdits(detail, edits);
  return threadState(
    THREAD_MODES[state] ?? "ready",
    FIXTURE_FAILURE,
    detail,
    edited
  );
};
