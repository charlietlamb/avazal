import { Duration } from "effect";
import { attachment, mixed, plain } from "./mime";
import { ana, maya, sam, TEST_OWNER, tom } from "./people";
import { type Person, person, type SeedThread } from "./seed-case";

const NOTIFICATION = { "auto-submitted": "auto-generated" };

const inbound = (
  subject: string,
  from: Person,
  text: string,
  ago: Duration.DurationInput,
  extra: Partial<SeedThread> = {},
  unread = true
): SeedThread => ({
  subject,
  triage: "needs_reply",
  messages: [{ from, to: [TEST_OWNER], ago, text, unread }],
  ...extra,
});

const update = (
  subject: string,
  from: Person,
  ago: Duration.DurationInput
): SeedThread => ({
  subject,
  triage: "automated",
  headers: NOTIFICATION,
  messages: [
    { from, to: [TEST_OWNER], ago, text: `${subject}. Nothing to do.` },
  ],
});

const waiting = (
  subject: string,
  to: Person,
  ago: Duration.DurationInput
): SeedThread => ({
  subject,
  triage: "needs_reply",
  messages: [
    { from: to, to: [TEST_OWNER], ago: "3 days", text: "Can you send it?" },
    { from: TEST_OWNER, to: [to], ago, text: "Sent, let me know." },
  ],
});

const crowd = Array.from({ length: 24 }, (_, index) =>
  person(`Person Number ${index + 1}`, `person${index + 1}@crowd.example`)
);

export const EDGE_THREADS: readonly SeedThread[] = [
  inbound(
    "An extraordinarily long subject line that keeps going well past any reasonable width so that truncation has to kick in cleanly with an ellipsis at the end of the lane",
    person(
      "Bartholomew Maximilian Featherstonehaugh-Worthington III of Northumberland",
      "bartholomew.maximilian.featherstonehaugh@an-extremely-long-domain-name.example"
    ),
    "A body whose snippet also goes on and on and on without stopping so that the snippet lane must truncate on one line rather than wrapping into the next row and breaking the fixed 76 pixel height.",
    "5 minutes"
  ),
  inbound(
    "مرحبا، هل يمكننا تحديد موعد للاجتماع؟",
    person("محمد عبد الله", "mohammed@example.ae"),
    "مرحبا تشارلي، هل يمكننا تحديد موعد للاجتماع الأسبوع المقبل؟",
    "20 minutes"
  ),
  inbound(
    "שלום, עדכון לגבי החוזה",
    person("דוד לוי", "david@example.co.il"),
    "היי צ'ארלי, מצרף את החוזה המעודכן.",
    "40 minutes",
    {},
    false
  ),
  inbound(
    "東京オフィスの件 🎉 – naïve café résumé",
    person("山田 太郎 😀", "taro@example.jp"),
    "お疲れ様です。来週の打ち合わせについてご相談です。",
    "1 hour"
  ),
  inbound("", sam, "No subject on this one, just a quick question?", "2 hours"),
  {
    subject: "Planning for the offsite with everyone",
    triage: "needs_reply",
    messages: [
      {
        from: crowd[0] as Person,
        to: [TEST_OWNER, ...crowd.slice(1, 12)],
        cc: crowd.slice(12),
        ago: "3 hours",
        text: "Everyone, can you confirm dates?",
        unread: true,
      },
      {
        from: crowd[3] as Person,
        to: [TEST_OWNER, ...crowd.slice(1, 12)],
        ago: "150 minutes",
        text: "Works for me.",
      },
      {
        from: crowd[7] as Person,
        to: [TEST_OWNER, ...crowd.slice(1, 12)],
        ago: "2 hours",
        text: "Me too, Charlie?",
        unread: true,
      },
    ],
  },
  {
    subject: "Signed contract and invoice attached",
    triage: "needs_reply",
    draft: {
      _tag: "Ready",
      body: "Thanks Maya, received both. I'll countersign today.",
    },
    messages: [
      {
        from: maya,
        to: [TEST_OWNER],
        ago: "4 hours",
        unread: true,
        mime: {
          snippet: "Both files attached, let me know if anything is off.",
          payload: mixed(
            plain("Both files attached, let me know if anything is off."),
            attachment("contract-final-signed.pdf", "application/pdf", 248_000),
            attachment("invoice-1042.pdf", "application/pdf", 61_000)
          ),
        },
      },
    ],
  },
  {
    subject: "Draft failed thread",
    triage: "needs_reply",
    draft: { _tag: "Failed", reason: "Model timed out" },
    messages: [
      {
        from: ana,
        to: [TEST_OWNER],
        ago: "5 hours",
        text: "Could you review the deck?",
      },
    ],
  },
  waiting("Following up on the proposal", tom, "6 hours"),
  update(
    "Your weekly report is ready",
    person("Acme", "noreply@acme.example"),
    "7 hours"
  ),
  inbound(
    "Read thread, other tab",
    ana,
    "FYI, no reply needed.",
    "8 hours",
    {
      triage: "other",
    },
    false
  ),
  inbound("Spam lookalike", maya, "Totally legit.", "9 hours", { spam: true }),
  inbound(
    "Already archived",
    sam,
    "Old news.",
    "10 hours",
    { archived: true },
    false
  ),
];

export const CATEGORY_THREADS: readonly SeedThread[] = [
  inbound("Needs reply unread", sam, "Can you confirm?", "1 hour"),
  inbound("Needs reply read", maya, "Thoughts?", "2 hours", {}, false),
  waiting("Waiting on Tom", tom, "3 hours"),
  update(
    "Payout sent",
    person("Stripe", "notifications@stripe.com"),
    "4 hours"
  ),
  inbound("Other tab note", ana, "No need to reply.", "5 hours", {
    triage: "other",
  }),
  inbound("Spam folder", maya, "Hello friend", "6 hours", { spam: true }),
  inbound(
    "Done thread",
    sam,
    "Archived.",
    "7 hours",
    { archived: true },
    false
  ),
];

const FIRST = ["Ava", "Ben", "Cara", "Dev", "Eli", "Fay", "Gus", "Hana"];
const TRIAGES = ["needs_reply", "other", "automated"] as const;

export const bulkThreads = (count: number): readonly SeedThread[] =>
  Array.from({ length: count }, (_, index) => {
    const name = FIRST[index % FIRST.length] ?? "Ava";
    const who = person(
      `${name} ${index}`,
      `${name.toLowerCase()}${index}@bulk.example`
    );
    const triage = TRIAGES[index % TRIAGES.length] ?? "other";
    return {
      subject: `Bulk thread ${index + 1}`,
      triage,
      ...(triage === "automated" ? { headers: NOTIFICATION } : {}),
      messages: [
        {
          from: who,
          to: [TEST_OWNER],
          ago: Duration.minutes(index * 7 + 1),
          text: `Message number ${index + 1} in the bulk mailbox.`,
          unread: index % 3 === 0,
        },
      ],
    };
  });
