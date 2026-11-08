import type { SmartLabel, ThreadDetail } from "@avazal/schema/mail/ai";
import { DESIGN_THREADS } from "@/components/dev/design/design-fixtures";
import { DESIGN_COMPOSE } from "@/components/dev/design/design-side-data";
import type { FixtureState } from "@/components/dev/dev-states";
import {
  message,
  OWNER,
  thread,
} from "@/components/dev/mail/fixtures/mail-fixture-builders";
import {
  applyEdits,
  type FixtureEdits,
} from "@/components/dev/mail/fixtures/mail-fixture-edits";
import {
  fixtureMailbox,
  pageFor as fixturePage,
  type ThreadMode,
  threadState,
} from "@/components/dev/mail/fixtures/mail-fixture-page";
import { INVESTORS } from "@/components/dev/settings/label-fixtures";
import { ApiError } from "@/lib/network/api";
import type { InboxState, ThreadState } from "@/mail/state/mail-state";
import type { MailView } from "@/mail/state/mail-view";

const DESIGN_STATES = [
  "design",
  "design-empty",
  "design-loading",
  "design-thread-loading",
  "design-thread-error",
] as const satisfies readonly FixtureState[];

export const isDesignState = (state: FixtureState) =>
  DESIGN_STATES.some((design) => design === state);

const DESIGN_LABELS: readonly SmartLabel[] = [INVESTORS];

const DESIGN_FAILURE = new ApiError("/v1/mail/threads/thr_design_nina", 504);

const october = (day: number, hour: number, minute = 0) =>
  new Date(2026, 9, day, hour, minute);

const MAILBOX = fixtureMailbox("Live");

const rescued = (
  key: string,
  from: string,
  subject: string,
  sentAt: Date,
  text: string
) =>
  thread(`thr_design_${key}`, {
    from,
    subject,
    tab: "other",
    unread: true,
    messages: [
      message(`msg_design_${key}_1`, { from, to: OWNER, sentAt, text }),
    ],
  });

const DESIGN_RESCUE: readonly ThreadDetail[] = [
  rescued(
    "nda",
    "Priya Raman <priyar@raman.co>",
    "Signed NDA attached",
    october(20, 17, 20),
    "Here's the countersigned copy for the Lumen intro."
  ),
  rescued(
    "export",
    "Sarah Kim <sarah.kim@harborproperty.com>",
    "Tenant export (CSV, 14 MB)",
    october(20, 15, 2),
    "Download link expires in 7 days."
  ),
];

const newestFirst = (left: ThreadDetail, right: ThreadDetail) =>
  right.thread.lastMessageAt.getTime() - left.thread.lastMessageAt.getTime();

const listed = (state: FixtureState, edits: FixtureEdits) =>
  DESIGN_THREADS.map((detail) => applyEdits(detail, edits))
    .filter(
      (detail) =>
        !(
          edits.archived.has(detail.thread.id) ||
          (state === "design-empty" && detail.thread.tab === "needs_reply")
        )
    )
    .toSorted(newestFirst);

const pageFor = (view: MailView, details: readonly ThreadDetail[]) =>
  fixturePage(view, details, {
    composeDrafts: DESIGN_COMPOSE.length,
    labels: DESIGN_LABELS,
    mailboxes: [MAILBOX],
    rescue: DESIGN_RESCUE,
  });

export const designInbox = (
  state: FixtureState,
  view: MailView,
  edits: FixtureEdits
): InboxState =>
  state === "design-loading"
    ? { status: "loading" }
    : {
        status: "ready",
        pending: false,
        page: pageFor(view, listed(state, edits)),
      };

export const designDetails = (edits: FixtureEdits) =>
  [...DESIGN_THREADS, ...DESIGN_RESCUE].map((detail) =>
    applyEdits(detail, edits)
  );

const DESIGN_THREAD_MODES: Partial<Record<FixtureState, ThreadMode>> = {
  "design-thread-loading": "loading",
  "design-thread-error": "error",
};

export const designThread = (
  state: FixtureState,
  threadId: string | null,
  edits: FixtureEdits
): ThreadState => {
  if (threadId === null) {
    return { status: "closed" };
  }
  const detail = designDetails(edits).find(
    (candidate) => candidate.thread.id === threadId
  );
  return threadState(
    DESIGN_THREAD_MODES[state] ?? "ready",
    DESIGN_FAILURE,
    detail,
    detail
  );
};
