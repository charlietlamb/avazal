import { MAIL_SUBJECTS } from "@avazal/fixtures/mail-scenarios";
import {
  ContactId,
  type ContactSummary,
} from "@avazal/schema/contacts/contacts";
import { ComposeDraft, ComposeDraftId } from "@avazal/schema/mail/ai";
import type { ScheduledSend } from "@avazal/schema/mail/api/outbox";
import { OutboxId } from "@avazal/schema/mail/sending/outbox";
import { EmailAddress } from "@avazal/schema/mail/sending/recipient";
import { Schema } from "effect";
import { DESIGN_THREADS } from "@/components/dev/design/design-fixtures";
import { ACCOUNT_ID } from "@/components/dev/mail/fixtures/mail-fixture-builders";
import type { DeviceSession } from "@/lib/auth/device-accounts";
import type { ThreadTab } from "@/tabs/store/tab-schema";

const email = Schema.decodeSync(EmailAddress);

const october = (day: number, hour: number, minute = 0) =>
  new Date(2026, 9, day, hour, minute);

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
    subject: MAIL_SUBJECTS.hiringPlan,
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
    MAIL_SUBJECTS.redlines,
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
    subject: MAIL_SUBJECTS.boardDeck,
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
