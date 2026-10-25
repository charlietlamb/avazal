import type { Attachment } from "@avazal/schema/chat-message";
import type { RichText } from "@avazal/schema/chat-rich-text";
import {
  app,
  type BoardConversation,
  type BoardMessage,
  by,
  clockOf,
  conversation,
  id,
  mention,
  paragraph,
  plain,
  readThrough,
  say,
  t,
} from "@avazal/testing/chat-board-builders";
import { TYPE_BLOCKS } from "@/components/dev/chat-type-blocks";

const MESSAGE_TYPES_CHANNEL = "C0TYPES";

const AUTUMN_BILLING = app("A0AUTUMNBILL", "Autumn Billing", {
  iconUrl: "/dev/logos/autumn.svg",
  memberId: id("U0AUTUMNBILL"),
});
const LINEAR = app("A0LINEAR", "Linear");
const LOOM = app("A0LOOM", "Loom");
const DRIVE = app("A0DRIVE", "Google Drive");
const ZOOM = app("A0ZOOM", "Zoom");
const WORKFLOWS = app("A0WORKFLOW", "Workflow Builder");

const blocks = (payload: unknown): readonly Attachment[] => [
  { _tag: "ProviderBlocks", provider: "slack", payload },
];

const inlineStyles: RichText = paragraph(
  t("Pricing page copy is in. "),
  t("Bold for the plan names,", { bold: true }),
  t(" "),
  t("italic for the footnotes,", { italic: true }),
  t(" "),
  t("no more annual toggle,", { strike: true }),
  t(" "),
  t("plan.tier", { code: true }),
  t(" renamed and "),
  t("underlined terms", { underline: true }),
  t(" "),
  {
    _tag: "Link",
    url: "https://useautumn.com/glossary",
    text: "link to the glossary.",
  }
);

const linksAndMentions: RichText = paragraph(
  mention("U0MAYA"),
  t(" can you sanity check the refund flow in "),
  { _tag: "ConversationMention", conversationExternalId: id("C0BILLING") },
  t(" with "),
  { _tag: "GroupMention", groupId: id("S0DESIGN") },
  t(" before 3? "),
  { _tag: "Broadcast", range: "here" },
  t(" spec is in the "),
  { _tag: "Link", url: "https://notion.so/pricing", text: "pricing brief" },
  t(" and the raw link is "),
  { _tag: "Link", url: "https://linear.app/autumn/issue/BIL-212" }
);

const emoji: RichText = paragraph(
  t("Shipped "),
  { _tag: "Emoji", name: "rocket" },
  t(" thanks all "),
  { _tag: "Emoji", name: "raised_hands", skinTone: 4 },
  t(" "),
  { _tag: "Emoji", name: "autumn" },
  t(" and "),
  { _tag: "Emoji", name: "shipit" }
);

const jumbo: RichText = paragraph(
  { _tag: "Emoji", name: "tada" },
  { _tag: "Emoji", name: "tada" }
);

const CODE = [
  "// Retry transient failures, log the rest",
  "const charge = yield* Billing.charge(invoice).pipe(",
  '  Effect.retry(Schedule.exponential("200 millis")),',
  '  Effect.tapError((error) => Log.warn("charge", error))',
  ")",
].join("\n");

const code: RichText = {
  blocks: [
    { _tag: "Section", inlines: [t("The retry was swallowing the error:")] },
    { _tag: "Code", inlines: [t(CODE)], language: "ts" },
  ],
};

const quoteAndLists: RichText = {
  blocks: [
    {
      _tag: "Quote",
      inlines: [
        t("Customers on annual plans should never see a proration line."),
      ],
    },
    { _tag: "Section", inlines: [t("Agreed. Plan for Monday:")] },
    {
      _tag: "List",
      style: "ordered",
      indent: 0,
      items: [
        [t("Hide proration for annual")],
        [t("Backfill the October invoices")],
      ],
    },
    {
      _tag: "List",
      style: "bullet",
      indent: 1,
      items: [[t("Northwind first")], [t("then everyone on Scale")]],
    },
    {
      _tag: "List",
      style: "ordered",
      indent: 0,
      offset: 2,
      items: [[t("Email the affected admins")]],
    },
  ],
};

const dateAndColour = (at: Date): RichText =>
  paragraph(
    t("Launch review is "),
    {
      _tag: "Date",
      at,
      format: "{date_short} at {time}",
      fallback: "Mon 26 Oct at 10:00",
    },
    t(" and the new accent is "),
    { _tag: "Color", value: "#1200FF" },
    t(" on the hero only.")
  );

const appSay = (
  at: Date,
  author: BoardMessage["author"],
  text: string,
  payload: unknown,
  extra: Partial<BoardMessage> = {}
): BoardMessage => ({
  ...say(at, author, plain(text), { attachments: blocks(payload) }),
  ...extra,
});

export const messageTypesConversation = (now: Date): BoardConversation => {
  const clock = clockOf(now);
  const at = (minutes: number) => clock.minutesAgo(minutes);
  const messages: readonly BoardMessage[] = [
    say(at(120), by("U0MAYA"), inlineStyles),
    say(at(118), by("U0DANIEL"), linksAndMentions),
    say(at(112), by("U0PRIYA"), emoji),
    say(at(111), by("U0SARAH"), jumbo),
    say(at(100), by("U0DANIEL"), code),
    say(at(96), by("U0MAYA"), quoteAndLists),
    say(at(90), by("U0CHARLIE"), dateAndColour(clock.daysAgo(-1, -45))),
    say(
      at(86),
      by("U0MAYA"),
      plain("Moving the review to 10:30, the room is booked until then."),
      { editedAt: at(85) }
    ),
    say(at(85), by("U0MAYA"), plain("Calendar invite is updated.")),
    say(
      at(80),
      by("U0PRIYA"),
      plain("is heads down on the onboarding flow until 3"),
      { kind: "me" }
    ),
    appSay(at(75), AUTUMN_BILLING, "Weekly revenue", TYPE_BLOCKS.layout),
    appSay(at(74), LINEAR, "Your issues", TYPE_BLOCKS.accessories),
    appSay(at(73), by("U0SARAH"), "Heads up", TYPE_BLOCKS.mixed, {
      kind: "message",
    }),
    appSay(at(72), AUTUMN_BILLING, "MRR chart", TYPE_BLOCKS.image),
    appSay(at(71), AUTUMN_BILLING, "Top accounts", TYPE_BLOCKS.table),
    appSay(at(70), LINEAR, "Cycle 42 summary", TYPE_BLOCKS.markdown),
    appSay(at(69), LOOM, "Walkthrough", TYPE_BLOCKS.video),
    appSay(at(68), DRIVE, "October close checklist", TYPE_BLOCKS.file),
    appSay(at(67), ZOOM, "Refund policy sync", TYPE_BLOCKS.call),
    appSay(at(66), AUTUMN_BILLING, "Task card", TYPE_BLOCKS.unknown),
    appSay(at(60), AUTUMN_BILLING, "Refund request", TYPE_BLOCKS.buttons),
    appSay(at(59), LINEAR, "New issue", TYPE_BLOCKS.selects),
    appSay(at(58), AUTUMN_BILLING, "Month-end checklist", TYPE_BLOCKS.choices),
    appSay(at(57), WORKFLOWS, "Expense request", TYPE_BLOCKS.inputs),
    appSay(at(56), AUTUMN_BILLING, "Deploy approval", TYPE_BLOCKS.pending),
    appSay(at(55), AUTUMN_BILLING, "Overage on Acme Corp", TYPE_BLOCKS.failing),
  ];
  return conversation(
    {
      externalId: id(MESSAGE_TYPES_CHANNEL),
      kind: "channel",
      name: "message-types",
      purpose: "Every Slack message type Avazal renders",
    },
    {
      memberIds: ["U0CHARLIE", "U0MAYA", "U0DANIEL", "U0PRIYA", "U0SARAH"].map(
        id
      ),
      lastReadId: readThrough(messages),
      messages,
    }
  );
};
