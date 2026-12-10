import {
  app,
  type BoardConversation,
  type BoardMessage,
  by,
  chatFile,
  clockOf,
  conversation,
  id,
  mention,
  paragraph,
  plain,
  readThrough,
  say,
  t,
  withReplies,
} from "@avazal/fixtures/chat-board-builders";
import {
  launchTracker,
  PILOT_PLAN_FILE,
} from "@avazal/fixtures/chat-board-surfaces";
import { BILLING, CALL_NOTES_FILE, GITHUB } from "@avazal/fixtures/chat-boards";
import type {
  Attachment,
  ChatFile,
  SystemEvent,
  TaskPreview,
} from "@avazal/schema/chat/messages/message";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { tsToDate } from "@avazal/slack/mapping/ts";
import {
  AGENT_PLAN_FIXTURE,
  LONG_PLAN_TITLE,
  LONG_TITLE_PLAN_FIXTURE,
} from "@/components/dev/chat/fixtures/chat-plan-fixture";
import { RICH_FIXTURES } from "@/components/dev/chat/fixtures/chat-rich-fixtures";
import {
  APP_UNFURL_BLOCKS,
  CLAUDE_DOC_TITLE,
  CLAUDE_DOC_URL,
  CLAUDE_UNFURL_BLOCKS,
  devLogo,
  type LogoUrl,
  typeBlocks,
} from "@/components/dev/chat/scenes/chat-type-blocks";

const MESSAGE_TYPES_CHANNEL = "C0TYPES";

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
  {
    _tag: "Link",
    url: "https://autumn.slack.com/archives/C0DESIGN/p1792310400000100",
  },
  t(" "),
  {
    _tag: "Link",
    url: "https://app.avazal.com/chat?conversation=chcv_c0design&message=1792310400.000100",
  },
  t(" "),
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

const markdownTable: RichText = paragraph(
  t(
    "Still different from Stripe on v0.3\n| Area | Emulator | Files |\n|---|---|---|\n| "
  ),
  t("billing_schedules", { code: true }),
  t(" | 501 (known) | 1 |\n| "),
  t("automatic_tax[enabled]", { code: true }),
  t(
    " for a registered jurisdiction (AU, GB) | 501 | 2 |\n| Mid-cycle upgrade on a schedule with a future anchor | $50.00 charged instead of a prorated $22.58 | 1 |\n| Yearly installment invoices | Stay "
  ),
  t("draft", { code: true }),
  t(
    " where Stripe pays them | 2 |\n| Cancel at period end with metered overage | 2 invoices instead of 3 | 1–3 |\n\n7 more files only fail because the Checkout URL isn't reachable."
  )
);

const CODE = [
  "// Retry transient failures, log the rest",
  "const charge = yield* Billing.charge(invoice).pipe(",
  '  Effect.retry(Schedule.exponential("200 millis")),',
  '  Effect.tapError((error) => Log.warn("charge", error))',
  ")",
].join("\n");

const PROSE_CODE =
  "Quick call on your Dec 3 question: the attach preview is accurate, but the attach itself is wrong. Attach keeps the scheduled switch, so Pro comes back Nov 20 and switches to Growth on Dec 3 as planned.";

const UNLABELLED_CODE =
  "SELECT id, email FROM users WHERE created_at > now() - interval '1 day' ORDER BY id;";

const code: RichText = {
  blocks: [
    { _tag: "Section", inlines: [t("The retry was swallowing the error:")] },
    { _tag: "Code", inlines: [t(CODE)], language: "ts" },
    { _tag: "Code", inlines: [t(PROSE_CODE)] },
    { _tag: "Code", inlines: [t(UNLABELLED_CODE)] },
  ],
};

const quoteAndParagraphs: RichText = {
  blocks: [
    {
      _tag: "Quote",
      inlines: [
        t("The real async win is available today: send "),
        t("async: true", { code: true }),
        t(" on their refund tracks."),
      ],
    },
    {
      _tag: "Section",
      inlines: [
        t(
          "Even if you do nothing and just make your refund track called use async, that would be a pretty decent win today\n\nLock and finalize will be the same, so you can also move to that\n\nYou don’t need to optimize anything more beyond that! We already have safe rate limits set on sync tracks per customer"
        ),
      ],
    },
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

export const FIXTURE_LINKED_THREAD = "mthr_daniel";
export const FIXTURE_LINKED_EVENT =
  "https://www.avazal.com/calendar?date=2026-10-19&event=cevt_harbor";

const crossLinks: RichText = paragraph(
  mention("U0DANIEL"),
  t(" replied in "),
  {
    _tag: "Link",
    url: `https://www.avazal.com/?thread=${FIXTURE_LINKED_THREAD}`,
  },
  t(", let's go through it at "),
  {
    _tag: "Link",
    url: FIXTURE_LINKED_EVENT,
  }
);

export const FIXTURE_SLACK_LIST = `https://autumn.slack.com/lists/T0AUTUMN/${launchTracker.fileId}`;
export const FIXTURE_SLACK_LIST_ITEM = `${FIXTURE_SLACK_LIST}?record_id=${launchTracker.tasks[1]?.id ?? "Rec0"}`;
export const FIXTURE_SLACK_CANVAS = `https://app.slack.com/docs/T0AUTUMN/${PILOT_PLAN_FILE.id}`;
export const FIXTURE_SLACK_PROFILE = "https://autumn.slack.com/team/U0MAYA";
const FIXTURE_SLACK_UNKNOWN_LIST =
  "https://autumn.slack.com/lists/T0AUTUMN/F0ARCHIVED?record_id=Rec0GONE";

const slackSurfaces: RichText = paragraph(
  t("Tracking it in "),
  { _tag: "Link", url: FIXTURE_SLACK_LIST },
  t(", this one is "),
  { _tag: "Link", url: FIXTURE_SLACK_LIST_ITEM },
  t(", plan in "),
  { _tag: "Link", url: FIXTURE_SLACK_CANVAS },
  t(", ask "),
  { _tag: "Link", url: FIXTURE_SLACK_PROFILE },
  t(", old board "),
  { _tag: "Link", url: FIXTURE_SLACK_UNKNOWN_LIST }
);

const SNIPPET = [
  "export const prorate = (plan: Plan, days: number) =>",
  '  plan.interval === "year" ? 0 : (plan.price / 30) * days;',
].join("\n");

export const SNIPPET_FILE: ChatFile = {
  id: id("F0SNIPPET"),
  name: "prorate.ts",
  title: "prorate.ts",
  mimeType: "text/plain",
  fileType: "typescript",
  mode: "snippet",
  size: SNIPPET.length,
  imageSize: null,
  access: "ok",
  deletedAt: null,
};

export const SNIPPET_HREF = `data:text/plain;charset=utf-8,${encodeURIComponent(SNIPPET)}`;

const DATADOG = app("A0DATADOG", "Datadog");
const CAPY = app("A0CAPY", "Capy", { iconUrl: "/dev/logos/capy.png" });

const TRACKER_ITEMS: readonly TaskPreview[] = launchTracker.tasks
  .slice(0, 1)
  .map((task) => ({
    _tag: "TaskPreview",
    url: `https://autumn.slack.com/lists/T0AUTUMN/${launchTracker.fileId}?record_id=${task.id}`,
    sourceId: launchTracker.fileId,
    sourceTitle: launchTracker.title,
    fields: launchTracker.fields,
    task,
  }));

const workObject = (updated: Date): readonly Attachment[] => [
  {
    _tag: "WorkObject",
    appId: id("A0CAPY"),
    url: "https://github.com/useautumn/autumn/pull/5864",
    source: "Capy",
    title: "#5864 · chore(deps): bump decode-uri-component to 0.5.1",
    subtitle: "Pull request in Capy",
    fields: [
      {
        label: "Status",
        value: { _tag: "Tags", tags: [{ label: "Ready", color: "grass" }] },
      },
      {
        label: "Created by",
        value: { _tag: "Members", memberIds: [id("U0CHARLIE")] },
      },
      { label: "Updated", value: { _tag: "Timestamp", at: updated } },
      {
        label: "Checks",
        value: { _tag: "Tags", tags: [{ label: "Passed", color: "grass" }] },
      },
      { label: "Changes", value: { _tag: "Text", text: plain("+11 −6") } },
    ],
    actions: [
      { label: "Open in Capy", url: "https://capy.ai", tone: "default" },
      { label: "Merge", url: null, tone: "primary" },
    ],
    updatedAt: updated,
  },
];

const INVESTIGATION_QUOTE = {
  _tag: "MessageShare",
  conversationExternalId: id("C0DESIGN"),
  messageId: id("1792310500.000100"),
  preview: {
    authorName: "The Riddler",
    authorIconUrl: null,
    inThread: true,
    text: "*Verdict:* Real, but a low-level problem. *What's happening:* • Only one Atom is affected. • 5xx per 10 minutes on that Atom: 10 at 22:50.",
    blocks: [
      {
        type: "header",
        text: { type: "plain_text", text: ":mag: AI investigation" },
      },
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: "*Verdict:* Real, but a low-level problem that has been building for days, not an outage. Confidence: high.",
        },
      },
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: "*What's happening:*\n• Only one Atom is affected: `dg_guis8d37uo7hbocttvcq5s8aofax`.\n• 5xx per 10 minutes on that Atom: 10 at 22:50, 11 at 23:00.",
        },
      },
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: "*Next step:* Find out what changed with the 11-16 17:28 boot.",
        },
      },
    ],
  },
} satisfies Attachment;

export const investigationMessage: BoardMessage = {
  ...say(
    tsToDate(INVESTIGATION_QUOTE.messageId),
    app("A0RIDDLER", INVESTIGATION_QUOTE.preview.authorName),
    { blocks: [] },
    {
      attachments: [
        {
          _tag: "ProviderBlocks",
          provider: "slack",
          payload: INVESTIGATION_QUOTE.preview.blocks,
          frame: {
            source: INVESTIGATION_QUOTE.preview.authorName,
            iconUrl: null,
            color: null,
          },
        },
      ],
    }
  ),
  id: INVESTIGATION_QUOTE.messageId,
};

const ATTACHMENTS = {
  pullRequest: [
    {
      _tag: "Card",
      title: "#418 Hide proration for annual plans",
      titleUrl: "https://github.com/avazal/core/pull/418",
      pretext: plain("Pull request opened in avazal/core"),
      text: plain(
        "Removes the proration line for annual subscriptions and backfills October invoices."
      ),
      authorName: "danielortiz",
      authorIconUrl: null,
      fields: [
        { title: "Reviewers", value: plain("mayachen"), short: true },
        { title: "Changes", value: plain("+214 −38"), short: true },
      ],
      imageUrl: null,
      thumbUrl: "/dev/logos/github-app.svg",
      footer: "avazal/core",
      footerIconUrl: "/dev/logos/github-app.svg",
      at: null,
      color: "#1A7F37",
    },
  ],
  alert: [
    {
      _tag: "Card",
      title: "Triggered: billing-api p95 latency above 800 ms",
      titleUrl: null,
      pretext: null,
      text: null,
      authorName: null,
      authorIconUrl: null,
      fields: [
        {
          title: "Monitor",
          value: plain("billing-api · production"),
          short: false,
        },
        { title: "Value", value: plain("1,240 ms"), short: false },
      ],
      imageUrl: "/dev/logos/autumn.svg",
      thumbUrl: null,
      footer: "Datadog",
      footerIconUrl: null,
      at: null,
      color: "#DC2626",
    },
  ],
  links: [
    {
      _tag: "Unfurl",
      url: "https://useautumn.com",
      title: "Autumn: Billing infrastructure for AI startups",
      text: "The drop-in billing layer for AI startups. Stop rebuilding usage limits, credit systems and subscription logic.",
      imageUrl: "/dev/logos/autumn.svg",
      imageSize: { width: 1200, height: 630 },
      service: "Autumn",
      serviceIconUrl: "/dev/logos/autumn.svg",
    },
    {
      _tag: "Unfurl",
      url: "https://docs.useautumn.com/pricing",
      title: "Pricing models",
      text: "Usage, credits, seats and hybrid plans with one API.",
      imageUrl: null,
      thumbUrl: "/dev/logos/autumn.svg",
      imageSize: null,
      service: "Autumn Docs",
      serviceIconUrl: "/dev/logos/autumn.svg",
    },
    {
      _tag: "MessageShare",
      conversationExternalId: id("C0CONNECT"),
      messageId: id("1793600000.000100"),
      preview: {
        authorName: "Liau Jian Jie",
        authorIconUrl: null,
        text: "<@U0CHARLIE> hey i saw <https://docs.useautumn.com/changelog|in the changelogs> that SMP is added to the billing configurations but i can't seem to see the flag in the <https://share.cleanshot.com/8VgFX0w6|billing configs page in my sandbox>",
      },
    },
  ],
  video: [
    {
      _tag: "Unfurl",
      url: "https://www.youtube.com/watch?v=usage",
      title: "How the best teams run usage-based pricing",
      text: "Lenny's Podcast · 1:02:14",
      imageUrl: "/dev/logos/autumn.svg",
      imageSize: null,
      video: true,
      service: "YouTube",
      serviceIconUrl: null,
    },
    {
      _tag: "MessageShare",
      conversationExternalId: id("C0DESIGN"),
      messageId: id("1792310400.000100"),
      preview: {
        authorName: "Maya Chen",
        authorIconUrl: null,
        text: "<@U0CHARLIE> pricing page needs *one plan per row* on mobile, the comparison table is unreadable at 375.",
        replyCount: 4,
      },
    },
    INVESTIGATION_QUOTE,
  ],
  appUnfurl: [
    {
      _tag: "ProviderBlocks",
      provider: "slack",
      payload: APP_UNFURL_BLOCKS,
      frame: { source: "Linear", iconUrl: null, color: null },
    },
  ],
} satisfies Record<string, readonly Attachment[]>;

const inThread = (
  message: BoardMessage,
  thread: Partial<NonNullable<BoardMessage["thread"]>>
): BoardMessage =>
  message.thread === null
    ? message
    : { ...message, thread: { ...message.thread, ...thread } };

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

const event = (
  sentAt: Date,
  memberId: string,
  system: SystemEvent
): BoardMessage => ({
  ...say(sentAt, by(memberId), plain(""), { kind: "system" }),
  system,
});

const fixtureFile = (
  fileId: string,
  name: string,
  mimeType: string,
  extra: Partial<ChatFile> = {}
): ChatFile => chatFile(fileId, name, { mimeType, size: 412_000, ...extra });

const CHIP_FILES: readonly ChatFile[] = [
  CALL_NOTES_FILE,
  fixtureFile("F0PILOTXLSX", "pilot-metrics.xlsx", "application/vnd.ms-excel", {
    size: 88_000,
  }),
  fixtureFile("F0CONTRACT", "harbor-contract.docx", "application/msword"),
  fixtureFile(
    "F0MSAPDF",
    "harbor-master-services-agreement-final-v7-signed.pdf",
    "application/pdf",
    { size: 2_400_000 }
  ),
];

const imageFile = (fileId: string, name: string) =>
  fixtureFile(fileId, name, "image/png", {
    imageSize: { width: 1440, height: 900 },
  });

const ROUND_FILES: readonly ChatFile[] = [1, 2, 3, 4, 5, 6].map((round) =>
  imageFile(`F0ROUND${round}`, `exploration-round-${round}.png`)
);

export const messageTypesConversation = (
  now: Date,
  logo: LogoUrl = devLogo
): BoardConversation => {
  const payloads = typeBlocks(logo);
  const clock = clockOf(now);
  const at = (minutes: number) => clock.minutesAgo(minutes);
  const messages: readonly BoardMessage[] = [
    say(at(120), by("U0MAYA"), inlineStyles),
    say(at(118), by("U0DANIEL"), linksAndMentions),
    say(at(112), by("U0PRIYA"), emoji),
    say(at(111), by("U0SARAH"), jumbo),
    say(at(100), by("U0DANIEL"), code),
    say(at(96), by("U0MAYA"), quoteAndLists),
    say(at(95.5), by("U0CHARLIE"), markdownTable),
    say(at(95), by("U0PRIYA"), quoteAndParagraphs),
    say(at(90), by("U0CHARLIE"), dateAndColour(clock.daysAgo(-1, -45))),
    say(at(88), by("U0CHARLIE"), crossLinks),
    say(at(87), by("U0PRIYA"), slackSurfaces),
    inThread(
      say(
        at(86),
        by("U0MAYA"),
        plain("Moving the review to 10:30, the room is booked until then."),
        { editedAt: at(85), rootAt: at(86) }
      ),
      { replyCount: 1, replyMemberIds: [id("U0DANIEL")], latestReplyAt: at(84) }
    ),
    say(at(85), by("U0MAYA"), plain("Calendar invite is updated.")),
    inThread(
      say(
        at(84),
        by("U0DANIEL"),
        plain("10:30 works, I'll bring the pricing deck."),
        { rootAt: at(86) }
      ),
      { broadcast: true }
    ),
    say(
      at(80),
      by("U0PRIYA"),
      plain("is heads down on the onboarding flow until 3"),
      { kind: "me" }
    ),
    appSay(at(75), BILLING, "Weekly revenue", payloads.layout),
    appSay(at(74), LINEAR, "Your issues", payloads.accessories),
    appSay(at(73), by("U0SARAH"), "Heads up", payloads.mixed, {
      kind: "message",
    }),
    ...withReplies(appSay(at(72), BILLING, "MRR chart", payloads.image), [
      say(at(71.5), BILLING, plain("Design variations"), {
        rootAt: at(72),
        attachments: [
          ...blocks(payloads.image),
          ...blocks([
            {
              type: "image",
              image_url: "/dev/images/fixture.svg",
              alt_text: "Pricing variation",
              image_width: 1440,
              image_height: 900,
            },
          ]),
        ],
      }),
      say(at(70.5), BILLING, plain("One final image"), {
        rootAt: at(72),
        attachments: blocks(payloads.image.slice(0, 1)),
      }),
    ]),
    appSay(at(71), BILLING, "Top accounts", payloads.table),
    appSay(at(70), LINEAR, "Cycle 42 summary", payloads.markdown),
    appSay(at(69), LOOM, "Walkthrough", payloads.video),
    appSay(at(68), DRIVE, "October close checklist", payloads.file),
    appSay(at(67), ZOOM, "Refund policy sync", payloads.call),
    appSay(at(66), BILLING, "Task card", payloads.unknown),
    appSay(at(60), BILLING, "Refund request", payloads.buttons),
    appSay(at(59), LINEAR, "New issue", payloads.selects),
    appSay(at(58), BILLING, "Month-end checklist", payloads.choices),
    appSay(at(57), WORKFLOWS, "Expense request", payloads.inputs),
    appSay(at(56), BILLING, "Deploy approval", payloads.pending),
    appSay(at(55), BILLING, "Overage on Acme Corp", payloads.failing),
    appSay(
      at(54),
      app("A0SENTRY", "Sentry", { iconUrl: logo("sentry.svg") }),
      "[autumn-server] Error",
      payloads.sentry
    ),
    appSay(
      at(53),
      app("A0SAZABI", "Sazabi", { iconUrl: logo("sazabi.png") }),
      "Reopened: server billing.attach",
      payloads.sazabi
    ),
    say(
      at(52),
      app("A0RIDDLER", "The Riddler"),
      plain("Blue/green swap completed"),
      {
        attachments: [
          {
            _tag: "ProviderBlocks",
            provider: "slack",
            payload: payloads.release,
            frame: { source: null, iconUrl: null, color: null },
          },
        ],
      }
    ),
    say(
      at(50),
      GITHUB,
      { blocks: [] },
      { attachments: ATTACHMENTS.pullRequest }
    ),
    say(at(49), DATADOG, { blocks: [] }, { attachments: ATTACHMENTS.alert }),
    say(
      at(48),
      CAPY,
      { blocks: [] },
      { attachments: workObject(clock.daysAgo(2)) }
    ),
    say(
      at(47),
      by("U0PRIYA"),
      paragraph(
        mention("U0MAYA"),
        t(" "),
        ...TRACKER_ITEMS.map((item) => ({
          _tag: "Link" as const,
          url: item.url,
        }))
      ),
      { attachments: TRACKER_ITEMS }
    ),
    say(
      at(45),
      by("U0CHARLIE"),
      paragraph(
        t("New site is live "),
        { _tag: "Link", url: "https://useautumn.com", text: "useautumn.com" },
        t(" and the docs "),
        {
          _tag: "Link",
          url: "https://docs.useautumn.com/pricing",
          text: "docs.useautumn.com/pricing",
        },
        t(", tracked in "),
        {
          _tag: "Link",
          url: "https://github.com/useautumn/autumn/pull/5579",
          text: "autumn#5579",
        }
      ),
      { attachments: ATTACHMENTS.links }
    ),
    say(
      at(40),
      by("U0PRIYA"),
      {
        blocks: [
          ...paragraph(t("Good talk on usage pricing. "), {
            _tag: "Link",
            url: "https://autumn.slack.com/archives/C0DESIGN/p1792310500000100",
            text: "Investigation thread",
          }).blocks,
          {
            _tag: "Section",
            inlines: [
              {
                _tag: "Link",
                url: "https://autumn.slack.com/archives/C0DESIGN/p1792310400000100",
              },
              { _tag: "Text", text: " and see Maya's note too 🙃 · " },
              {
                _tag: "Link",
                url: "https://example.com/pricing",
                text: "Usage pricing guide",
              },
            ],
          },
        ],
      },
      { attachments: ATTACHMENTS.video }
    ),
    say(
      at(35),
      by("U0DANIEL"),
      paragraph(t("Can someone pick this up? "), {
        _tag: "Link",
        url: "https://linear.app/autumn/issue/BIL-221",
      }),
      { attachments: ATTACHMENTS.appUnfurl }
    ),
    say(
      at(33),
      by("U0DANIEL"),
      paragraph({ _tag: "Link", url: CLAUDE_DOC_URL, text: CLAUDE_DOC_TITLE }),
      {
        attachments: [
          {
            _tag: "ProviderBlocks",
            provider: "slack",
            payload: CLAUDE_UNFURL_BLOCKS,
            frame: { source: null, iconUrl: null, color: null },
          },
        ],
      }
    ),
    say(at(30), by("U0DANIEL"), plain("The proration helper:"), {
      files: [SNIPPET_FILE],
    }),
    {
      ...say(at(25), by("U0MAYA"), plain("This message was deleted."), {
        kind: "system",
      }),
      system: { _tag: "tombstone" },
    },
    event(at(22), "U0SARAH", {
      _tag: "joined",
      memberId: id("U0SARAH"),
      inviterId: null,
    }),
    event(at(22), "U0PRIYA", {
      _tag: "joined",
      memberId: id("U0PRIYA"),
      inviterId: null,
    }),
    event(at(21), "U0DANIEL", {
      _tag: "joined",
      memberId: id("U0DANIEL"),
      inviterId: null,
    }),
    event(at(21), "U0ANA", { _tag: "left", memberId: id("U0ANA") }),
    event(at(18), "U0CHARLIE", {
      _tag: "topic",
      topic: "Every Slack message type Avazal renders",
    }),
    event(at(16), "U0DANIEL", { _tag: "pinned", messageId: null }),
    event(at(12), "U0MAYA", {
      _tag: "huddle",
      startedAt: at(46),
      endedAt: at(12),
      memberIds: ["U0MAYA", "U0DANIEL", "U0PRIYA"].map(id),
    }),
    appSay(at(11), ZOOM, "Design review", payloads.endedCall),
    say(at(10), by("U0CHARLIE"), plain("Everything from the Harbor call:"), {
      files: CHIP_FILES,
    }),
    say(at(9), by("U0SARAH"), plain("Final pricing hero:"), {
      files: [imageFile("F0PRICINGHERO", "pricing-hero.png")],
    }),
    say(
      at(7),
      app("A0DEVIN", "Devin"),
      plain("✅ Read routes ✅ inspect dependencies ✅ Files: edited 2"),
      { attachments: blocks([AGENT_PLAN_FIXTURE]), editedAt: at(6) }
    ),
    say(at(5), app("A0DEVIN", "Devin"), plain("Rich component review"), {
      attachments: blocks(RICH_FIXTURES),
    }),
    say(at(4), app("A0DEVIN", "Devin"), plain(LONG_PLAN_TITLE), {
      attachments: blocks([LONG_TITLE_PLAN_FIXTURE]),
      editedAt: at(3),
    }),
    say(at(8), by("U0SARAH"), plain("And the exploration rounds:"), {
      files: ROUND_FILES,
    }),
    say(at(2.5), by("U0SARAH"), plain("Uploaded and app images:"), {
      files: [
        imageFile("F0MIXEDUPLOAD", "mixed-upload.png"),
        imageFile("F0MIXEDSHARE", "shared-upload.png"),
      ],
      attachments: [
        ...blocks(payloads.image.slice(0, 1)),
        {
          _tag: "MessageShare",
          conversationExternalId: id("D0HYDEN"),
          messageId: id("1793900000.000200"),
          fileIds: [id("F0MIXEDSHARE")],
          preview: {
            authorName: "Hyden Polikoff",
            authorIconUrl: null,
            text: "Reference image",
            replyCount: 0,
          },
        },
      ],
    }),
    say(at(2), by("U0PRIYA"), plain("Can you take a look at this one?"), {
      files: [imageFile("F0ENDPOINT500", "endpoint-500.png")],
      attachments: [
        {
          _tag: "MessageShare",
          conversationExternalId: id("D0HYDEN"),
          messageId: id("1793900000.000100"),
          fileIds: [id("F0ENDPOINT500")],
          preview: {
            authorName: "Hyden Polikoff",
            authorIconUrl: null,
            text: "Messing around with this endpoint, but seeing a 500! Let me know if I am doing something wrong here",
            replyCount: 2,
          },
        },
      ],
    }),
  ];
  return conversation(
    {
      externalId: id(MESSAGE_TYPES_CHANNEL),
      kind: "channel",
      name: "message-types",
      purpose:
        ":information_source: Every Slack message type <https://avazal.com|Avazal> renders",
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
