import { ContactId, type ContactSummary } from "@avazal/schema/contacts";
import type { InboxMailbox, InboxPage } from "@avazal/schema/mail";
import {
  ComposeDraft,
  ComposeDraftId,
  type SmartLabel,
  type Tab,
  type TabCounts,
  type ThreadDetail,
} from "@avazal/schema/mail-ai";
import { OutboxId } from "@avazal/schema/outbox";
import type { ScheduledSend } from "@avazal/schema/outbox-api";
import { EmailAddress } from "@avazal/schema/recipient";
import { Schema } from "effect";
import { DESIGN_THREADS } from "@/components/dev/design-fixtures";
import type { FixtureState } from "@/components/dev/dev-states";
import { INVESTORS } from "@/components/dev/label-fixtures";
import {
  ACCOUNT_ID,
  message,
  OWNER,
  thread,
} from "@/components/dev/mail-fixture-builders";
import {
  applyEdits,
  type FixtureEdits,
} from "@/components/dev/mail-fixture-edits";
import type { DeviceSession } from "@/lib/device-accounts";
import { MailRequestError } from "@/mail/mail-api";
import type { InboxState, ThreadState } from "@/mail/mail-state";
import { type MailView, matchView } from "@/mail/mail-view";
import { draftsToReview, hasDraftToReview } from "@/mail/reader-intro";
import type { ThreadTab } from "@/mail/thread-tabs";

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

const DESIGN_FAILURE = new MailRequestError(
  "/v1/mail/threads/thr_design_nina",
  504
);

const email = Schema.decodeSync(EmailAddress);

const october = (day: number, hour: number, minute = 0) =>
  new Date(2026, 9, day, hour, minute);

const MAILBOX: InboxMailbox = {
  id: ACCOUNT_ID,
  email: "charlie@avazal.com",
  status: "Live",
  statusReason: null,
  sorting: null,
};

export const DESIGN_COMPOSE: readonly ComposeDraft[] = [
  new ComposeDraft({
    id: ComposeDraftId.make("mcmp_design_jordan"),
    accountId: ACCOUNT_ID,
    from: null,
    to: [{ email: email("jordan@lumenhealth.com"), name: "Jordan Lee" }],
    cc: [],
    bcc: [],
    subject: "",
    body: "Hi Jordan, great to meet you through Priya. Before the demo, could you share how your team uses the CRM today?",
    attachments: [],
    updatedAt: october(21, 8, 5),
  }),
  new ComposeDraft({
    id: ComposeDraftId.make("mcmp_design_hiring"),
    accountId: ACCOUNT_ID,
    from: null,
    to: [],
    cc: [],
    bcc: [],
    subject: "Hiring plan for Q1",
    body: "Two engineers and a designer, starting January.",
    attachments: [],
    updatedAt: october(20, 10, 40),
  }),
];

const scheduledSend = (
  key: string,
  sendAt: Date,
  subject: string,
  to: ScheduledSend["to"],
  body: string
): ScheduledSend => ({
  id: OutboxId.make(`mout_design_${key}`),
  accountId: ACCOUNT_ID,
  source: "compose",
  sourceId: `mcmp_design_scheduled_${key}`,
  status: "scheduled",
  sendAt,
  subject,
  to,
  body,
  attachments: [],
  error: null,
});

export const DESIGN_SCHEDULED: readonly ScheduledSend[] = [
  scheduledSend(
    "daniel",
    october(21, 20, 0),
    "Pilot contract redlines",
    [{ email: email("danielo@harborproperty.com"), name: "Daniel Ortiz" }],
    "Signed copy attached. Looking forward to kicking off."
  ),
  scheduledSend(
    "nina",
    october(22, 9, 0),
    "Renewal pricing for 2027",
    [{ email: email("okafor@greenleafliving.com"), name: "Nina Okafor" }],
    "Following up on the pricing. Happy to jump on a call."
  ),
  scheduledSend(
    "investors",
    october(26, 8, 30),
    "October investor update",
    [
      { email: email("maya.c@northwind.vc"), name: "Maya Chen" },
      { email: email("ben@ashworth.vc"), name: "Ben Ashworth" },
      { email: email("ana.ruiz@northwind.vc"), name: "Ana Ruiz" },
    ],
    "Hi all,\n\nQuick update for October:\n\n– Harbor pilot signed, 40 buildings from January\n– 3 new logos, including Lumen Health\n– Burn down 12% month on month\n\nHappy to go deeper on any of it.\n\nCharlie"
  ),
  scheduledSend(
    "tom",
    new Date(2027, 0, 8, 10, 0),
    "Happy new year",
    [{ email: email("tombecker@becker.studio"), name: "Tom Becker" }],
    "Lunch to kick off the year? Same place as last time."
  ),
];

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

const labelCountsOf = (details: readonly ThreadDetail[]) =>
  Object.fromEntries(
    DESIGN_LABELS.map((label) => [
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

const pageFor = (
  view: MailView,
  details: readonly ThreadDetail[]
): InboxPage => {
  const unread = details.filter((detail) => detail.thread.unread);
  return {
    mailboxes: [MAILBOX],
    threads: (isRescueView(view)
      ? DESIGN_RESCUE
      : details.filter(inView(view))
    ).map((detail) => detail.thread),
    counts: countsOf(details),
    unreadCounts: countsOf(unread),
    labels: DESIGN_LABELS,
    labelCounts: labelCountsOf(details),
    labelUnreadCounts: labelCountsOf(unread),
    drafts:
      draftsToReview(details.map((detail) => detail.thread)) +
      DESIGN_COMPOSE.length,
    rescue: DESIGN_RESCUE.length,
  };
};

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
  if (state === "design-thread-loading") {
    return { status: "loading", row: detail?.thread ?? null };
  }
  if (state === "design-thread-error") {
    return {
      status: "error",
      error: DESIGN_FAILURE,
      row: detail?.thread ?? null,
    };
  }
  return detail === undefined
    ? { status: "missing" }
    : { status: "ready", detail };
};

const logo = (key: string, name: string, address: string): ContactSummary => ({
  id: ContactId.make(`cnt_design_${key}`),
  name,
  email: address,
  photoUrl: `/dev/logos/${key}.png`,
  company: name,
  title: null,
  strength: "none",
  pinned: false,
  lastInteractionAt: null,
});

export const DESIGN_CONTACTS: readonly ContactSummary[] = [
  logo("linear", "Linear", "notifications@linear.app"),
  logo("github", "GitHub", "notifications@github.com"),
  logo("calendly", "Calendly", "notifications@calendly.com"),
  logo("stripe", "Stripe", "receipts@stripe.com"),
  logo("vercel", "Vercel", "notifications@vercel.com"),
  logo("notion", "Notion", "notify@mail.notion.so"),
  logo("google", "Google Workspace", "workspace-noreply@google.com"),
];

export const DESIGN_TABS = [
  {
    id: "thr_design_ana",
    subject: "Board deck feedback",
    from: "Ana Ruiz",
    fromEmail: "ana.ruiz@northwind.vc",
  },
  {
    id: "thr_design_seed",
    subject: "Seed round intro",
    from: "Daniel Ortiz +2",
    fromEmail: "dortiz@seedfund.vc",
  },
] as const;

const MANY_TAB_IDS = [
  "thr_design_maya",
  "thr_design_daniel",
  "thr_design_priya",
  "thr_design_sarah",
  "thr_design_tom",
  "thr_design_ana",
  "thr_design_seed",
  "thr_design_owen",
  "thr_design_rachel",
  "thr_design_jordan",
  "thr_design_ben",
];

const DESIGN_THREAD_TABS: readonly ThreadTab[] = [
  ...DESIGN_TABS,
  ...DESIGN_THREADS.map(({ thread }) => ({
    id: thread.id,
    subject: thread.subject,
    from: thread.from,
    fromEmail: thread.fromEmail,
  })),
];

export const DESIGN_MANY_TABS = MANY_TAB_IDS.flatMap((id) =>
  DESIGN_THREAD_TABS.filter((tab) => tab.id === id).slice(0, 1)
);

export const DESIGN_DEVICE_SESSIONS: readonly DeviceSession[] = [
  {
    session: { token: "design-session-avazal" },
    user: {
      id: "design-user-avazal",
      email: "charlie@avazal.com",
      name: "Charlie Lamb",
    },
  },
  {
    session: { token: "design-session-autumn" },
    user: {
      id: "design-user-autumn",
      email: "charlie@useautumn.com",
      name: "Charlie Lamb",
    },
  },
];
