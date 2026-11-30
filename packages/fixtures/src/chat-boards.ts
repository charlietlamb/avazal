import type { ChatFile } from "@avazal/schema/chat/messages/message";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { APP_BLOCKS } from "./chat-board-blocks";
import {
  app,
  appMember,
  type BoardMessage,
  by,
  type ChatBoard,
  clockOf,
  conversation,
  id,
  link,
  mention,
  paragraph,
  person,
  plain,
  readThrough,
  say,
  t,
  tsOf,
  withReplies,
} from "./chat-board-builders";
import {
  customersHuddle,
  designHuddle,
  engHuddle,
  LAUNCH_TRACKER_FILE,
  northwindHuddle,
  PILOT_PLAN_FILE,
} from "./chat-board-surfaces";

import {
  AVATARS,
  BILLING_APP,
  COMPANY,
  MEMBERS,
  PULLS,
  pullUrl,
  REPOSITORY,
} from "./story";

export const BOARD_ME = id(MEMBERS.charlie);

const TEAM = [
  MEMBERS.charlie,
  MEMBERS.maya,
  MEMBERS.daniel,
  MEMBERS.priya,
  MEMBERS.sarah,
  MEMBERS.tom,
].map(id);

const LOGOS = {
  brindle: "/dev/logos/brindle.svg",
  github: "/dev/logos/github-app.svg",
} as const;

const BRANDS = {
  northwind: { name: "Northwind", domain: "northwind.test" },
  paylark: { name: "Paylark", domain: "paylark.test" },
  skyhook: { name: "Skyhook", domain: "skyhook.test" },
  trackwell: { name: "Trackwell", domain: "trackwell.test" },
} as const;

const PARTNERS = [
  {
    org: "E0STRIPE",
    channel: "C0STRIPE",
    ...BRANDS.paylark,
    contact: ["U0LENA", "Lena Fischer", "Partner manager"],
    line: "Billing migration plan is in the doc, have a look when you can.",
    minutesAgo: 90,
  },
  {
    org: "E0VERCEL",
    channel: "C0VERCEL",
    ...BRANDS.skyhook,
    contact: ["U0JAMES", "James Park", "Solutions engineer"],
    line: "Edge config is rolled out to your preview projects.",
    minutesAgo: 240,
  },
  {
    org: "E0LINEAR",
    channel: "C0LINEAR",
    ...BRANDS.trackwell,
    contact: ["U0NOOR", "Noor Khalil", "Customer success"],
    line: "Sync for the triage view ships next week.",
    minutesAgo: 60 * 26,
  },
] as const;

const partnerSlug = (name: string) => name.toLowerCase();

export const BILLING = app("A0AUTUMNBILL", BILLING_APP, {
  iconEmoji: `:${COMPANY.slug}:`,
  memberId: id("U0AUTUMNBILL"),
});
export const GITHUB = app("A0GITHUB", "GitHub", {
  iconUrl: LOGOS.github,
  memberId: id("U0GITHUB"),
});
const SAZABI = app("A0SAZABI", "Lookout", {
  iconEmoji: ":rotating_light:",
});
const CAPTAIN = app("A0CAPY", "waguri", {
  iconUrl: `${AVATARS}/keiko.svg`,
  botId: id("B0CAPY"),
});

export const CALL_NOTES_FILE: ChatFile = {
  id: id("F0CALLNOTES"),
  name: "harbor-pm-call-notes.pdf",
  title: "Harbor PM — call notes.pdf",
  mimeType: "application/pdf",
  fileType: "pdf",
  mode: "hosted",
  size: 219_136,
  imageSize: null,
  access: "ok",
  deletedAt: null,
};

const screenshot: ChatFile = {
  id: id("F0SCREENSHOT"),
  name: "Screenshot 2026-10-19.png",
  title: "Screenshot 2026-10-19.png",
  mimeType: "image/png",
  fileType: "png",
  mode: "hosted",
  size: 412_880,
  imageSize: { width: 1440, height: 900 },
  access: "ok",
  deletedAt: null,
};

const blocks = (entry: { readonly blocks: unknown }) => [
  {
    _tag: "ProviderBlocks" as const,
    provider: "slack" as const,
    payload: entry.blocks,
  },
];

const releaseChecklist: RichText = {
  blocks: [
    {
      _tag: "Section",
      inlines: [
        t("Release checklist ", { bold: true }),
        t("for v2.14 ", { italic: true }),
        t("Friday ", { strike: true }),
        t("billing-api ", { code: true }),
        { _tag: "Link", url: `${COMPANY.docs}/runbook`, text: "runbook" },
        t(" "),
        { _tag: "Emoji", name: COMPANY.slug },
        t(" "),
        { _tag: "Broadcast", range: "here" },
      ],
    },
    {
      _tag: "List",
      style: "bullet",
      indent: 0,
      items: [
        [t("Run the export against the sandbox")],
        [t("Check the proration fix on Harbor")],
      ],
    },
    { _tag: "Quote", inlines: [t("Ship nothing on Friday afternoon")] },
    { _tag: "Code", inlines: [t("bun run export --tenant harbor")] },
  ],
};

const designMessages = (clock: ReturnType<typeof clockOf>) => {
  const signedAt = clock.minutesAgo(95);
  return {
    read: clock.daysAgo(1, 0),
    messages: [
      say(clock.daysAgo(1, 18), by(MEMBERS.daniel), {
        blocks: [
          {
            _tag: "Section",
            inlines: [
              t(
                "Export script for Harbor is up. Run it against the sandbox first:"
              ),
            ],
          },
          {
            _tag: "Code",
            inlines: [
              t(
                "bun run export --tenant harbor \\\n--since 2018-01-01 --format csv"
              ),
            ],
          },
        ],
      }),
      say(
        clock.daysAgo(1, 0),
        by(MEMBERS.charlie),
        plain("Call notes attached"),
        {
          files: [CALL_NOTES_FILE],
          reactions: [{ emoji: "raised_hands", memberIds: [id(MEMBERS.maya)] }],
        }
      ),
      ...withReplies(
        say(
          signedAt,
          by(MEMBERS.maya),
          plain("Northwind signed page is live"),
          {
            attachments: [
              {
                _tag: "Unfurl",
                url: `${COMPANY.docs}/northwind-pilot`,
                title: "Northwind pilot — success criteria",
                text: "Owners, dates and the three metrics we agreed on the kickoff call.",
                imageUrl: null,
                imageSize: null,
                service: `${COMPANY.name} Docs`,
                serviceIconUrl: null,
              },
            ],
            reactions: [
              {
                emoji: "eyes",
                memberIds: [id(MEMBERS.daniel), id(MEMBERS.priya)],
              },
              { emoji: "white_check_mark", memberIds: [id(MEMBERS.charlie)] },
            ],
          }
        ),
        [
          say(
            clock.minutesAgo(60),
            by(MEMBERS.daniel),
            plain(
              "Looks good. I'll wire the metrics into the dashboard today."
            ),
            { rootAt: signedAt }
          ),
          say(
            clock.minutesAgo(30),
            by(MEMBERS.priya),
            plain("Copy on the hero needs one more pass, I'll send it over."),
            { rootAt: signedAt }
          ),
          say(
            clock.minutesAgo(12),
            by(MEMBERS.charlie),
            plain("Thanks both. Let's walk Northwind through it on Thursday."),
            { rootAt: signedAt }
          ),
        ]
      ),
      say(
        clock.minutesAgo(54),
        by(MEMBERS.priya),
        paragraph(mention(MEMBERS.charlie), t(" new inbox layout — thoughts?")),
        { files: [screenshot] }
      ),
    ],
    following: [tsOf(signedAt)],
  };
};

const engMessages = (clock: ReturnType<typeof clockOf>) => {
  const alertAt = clock.minutesAgo(70);
  return {
    messages: [
      say(
        clock.minutesAgo(130),
        GITHUB,
        plain("Pull request opened: #482 Proration fix for mid-cycle upgrades"),
        {
          attachments: [
            {
              _tag: "Card",
              title: "#482 Proration fix for mid-cycle upgrades",
              titleUrl: pullUrl(PULLS.proration.number),
              pretext: null,
              text: plain(
                "Fixes double charges when a plan changes mid-cycle. Closes BILL-412."
              ),
              authorName: "daniel-ortiz",
              authorIconUrl: null,
              fields: [
                {
                  title: "Repository",
                  value: REPOSITORY.full,
                  short: true,
                },
                { title: "Reviewers", value: "Tom Becker", short: true },
              ],
              imageUrl: null,
              footer: "GitHub",
              color: "#2EB67D",
            },
          ],
        }
      ),
      ...withReplies(
        say(alertAt, SAZABI, plain(APP_BLOCKS.sazabiResolved.text), {
          attachments: blocks(APP_BLOCKS.sazabiResolved),
          editedAt: clock.minutesAgo(66),
        }),
        [
          say(
            clock.minutesAgo(64),
            by(MEMBERS.tom),
            plain("Confirmed, one-off plans sync again."),
            { rootAt: alertAt }
          ),
          say(
            clock.minutesAgo(62),
            CAPTAIN,
            plain("Added a regression test for mid-cycle plan changes."),
            { rootAt: alertAt }
          ),
        ]
      ),
      say(clock.minutesAgo(40), by(MEMBERS.daniel), releaseChecklist, {
        pinned: true,
        attachments: [
          {
            _tag: "Unfurl",
            url: COMPANY.site,
            title: `${COMPANY.name}: Billing infrastructure for AI startups`,
            text: "The drop-in billing layer for AI startups. Stop rebuilding usage limits, credit systems, and subscription logic.",
            imageUrl: null,
            imageSize: null,
            service: COMPANY.name,
            serviceIconUrl: LOGOS.brindle,
          },
        ],
      }),
      say(
        clock.minutesAgo(25),
        by(MEMBERS.tom),
        paragraph(
          t("Deploy window moves to 11:00. "),
          mention(MEMBERS.daniel),
          t(" can you own the rollout?")
        )
      ),
    ],
  };
};

const supportDraftText = paragraph(
  t("Support agent drafted a reply to "),
  link("mailto:sarah@harbor.io", "sarah@harbor.io")
);

const billingMessages = (clock: ReturnType<typeof clockOf>) => {
  const approvals = [
    {
      entry: APP_BLOCKS.refundRequest,
      content: plain(APP_BLOCKS.refundRequest.text),
    },
    {
      entry: APP_BLOCKS.planChange,
      content: plain(APP_BLOCKS.planChange.text),
    },
    {
      entry: APP_BLOCKS.usageLimit,
      content: plain(APP_BLOCKS.usageLimit.text),
    },
    { entry: APP_BLOCKS.supportDraft, content: supportDraftText },
  ].map(({ entry, content }, index) =>
    say(clock.minutesAgo(200 - index * 6), BILLING, content, {
      attachments: blocks(entry),
    })
  );
  const deployAt = clock.minutesAgo(170);
  return {
    read: clock.minutesAgo(170),
    messages: [
      ...approvals,
      ...withReplies(
        say(deployAt, BILLING, plain(APP_BLOCKS.deployApproval.text), {
          attachments: blocks(APP_BLOCKS.deployApproval),
        }),
        [
          say(
            clock.minutesAgo(140),
            by(MEMBERS.sarah),
            plain("Approved. Rolling out now."),
            { rootAt: deployAt }
          ),
          say(clock.minutesAgo(135), BILLING, plain("Rollout started."), {
            rootAt: deployAt,
          }),
        ]
      ),
    ],
    following: [tsOf(deployAt)],
  };
};

const dm = (
  memberId: string,
  messages: readonly BoardMessage[],
  kind: "dm" | "self" = "dm"
) =>
  conversation(
    {
      externalId: id(`D0${memberId.slice(2)}`),
      kind,
      dmMemberId: id(memberId),
    },
    {
      memberIds: [...new Set([BOARD_ME, id(memberId)])],
      lastReadId: readThrough(messages),
      messages,
    }
  );

export const chatBoard = (now: Date): ChatBoard => {
  const clock = clockOf(now);
  const design = designMessages(clock);
  const huddle = designHuddle(clock);
  const eng = engMessages(clock);
  const billing = billingMessages(clock);
  const customers = [
    say(
      clock.daysAgo(2, 30),
      by(MEMBERS.charlie),
      plain("Northwind kickoff is booked for the 4th.")
    ),
    say(
      clock.minutesAgo(48),
      by(MEMBERS.sarah),
      plain("Harbor renewed for two more years.")
    ),
    say(
      clock.minutesAgo(20),
      by(MEMBERS.sarah),
      plain("Acme wants a call about overage pricing. Anyone free Thursday?")
    ),
  ];
  const northwind = [
    say(
      clock.daysAgo(1, 120),
      by(MEMBERS.charlie),
      plain("Welcome Ana! This is our shared space for the pilot.")
    ),
    say(
      clock.minutesAgo(35),
      by(MEMBERS.ana),
      plain("Signed copy is back from legal. Kicking off on the 4th.")
    ),
  ];
  const general = [
    {
      ...say(clock.daysAgo(3, 260), by(MEMBERS.ana), plain(""), {
        kind: "system",
      }),
      system: {
        _tag: "joined" as const,
        memberId: id(MEMBERS.ana),
        inviterId: id(MEMBERS.charlie),
      },
    },
    say(
      clock.daysAgo(3, 200),
      by(MEMBERS.tom),
      plain("Offsite dates are locked: 12 to 14 March in Lisbon.")
    ),
    say(
      clock.daysAgo(3, 190),
      by(MEMBERS.tom),
      paragraph(
        mention(MEMBERS.maya),
        t(" can you book the venue in "),
        { _tag: "ConversationMention", conversationExternalId: id("C0DESIGN") },
        t(" with "),
        { _tag: "GroupMention", groupId: id("S0DESIGN") },
        t("?")
      )
    ),
  ];
  const leadership = [
    say(
      clock.daysAgo(1, 300),
      by(MEMBERS.tom),
      plain("Board deck draft is in the drive. Comments by Friday please.")
    ),
  ];
  const group = [
    say(
      clock.daysAgo(4, 60),
      by(MEMBERS.maya),
      plain("Lunch Thursday after the Northwind call?")
    ),
    say(clock.daysAgo(4, 55), by(MEMBERS.daniel), plain("In")),
  ];
  return {
    workspace: {
      externalId: id("T0AUTUMN"),
      name: COMPANY.name,
      domain: COMPANY.slug,
      iconUrl: null,
      ownAppId: id("A0AUTUMNBILL"),
      plan: "paid",
    },
    me: BOARD_ME,
    usergroups: [
      {
        externalId: id("S0DESIGN"),
        handle: "design-team",
        name: "Design team",
        description: "Product design and research",
        memberIds: [id(MEMBERS.maya), id(MEMBERS.priya), id(MEMBERS.charlie)],
      },
      {
        externalId: id("S0ENG"),
        handle: "eng",
        name: "Engineering",
        description: "Everyone who ships code",
        memberIds: [id(MEMBERS.daniel), id(MEMBERS.tom), id(MEMBERS.charlie)],
      },
      {
        externalId: id("S0ONCALL"),
        handle: "oncall",
        name: "On-call",
        description: null,
        memberIds: [id(MEMBERS.tom)],
      },
    ],
    orgs: [
      {
        externalId: id("E0AUTUMN"),
        name: COMPANY.name,
        domain: COMPANY.domain,
        iconUrl: null,
        isHome: true,
      },
      {
        externalId: id("E0NORTHWIND"),
        name: "Northwind",
        domain: BRANDS.northwind.domain,
        iconUrl: null,
        isHome: false,
      },
      ...PARTNERS.map((partner) => ({
        externalId: id(partner.org),
        name: partner.name,
        domain: partner.domain,
        iconUrl: null,
        isHome: false,
      })),
    ],
    members: [
      person(MEMBERS.charlie, "Charlie Lamb", "Founder", { admin: true }),
      person(MEMBERS.maya, "Maya Chen", "Design lead", {
        status: { emoji: ":palm_tree:", text: "Back Monday", expiresAt: null },
      }),
      person(MEMBERS.daniel, "Daniel Ortiz", "Engineer", {
        timeZone: "America/New_York",
      }),
      person(MEMBERS.priya, "Priya Raman", "Product designer"),
      person(MEMBERS.sarah, "Sarah Kim", "Customer success", {
        timeZone: "America/Los_Angeles",
      }),
      person(MEMBERS.tom, "Tom Becker", "Engineering manager", {
        timeZone: "Europe/Berlin",
      }),
      person(MEMBERS.ana, "Ana Ruiz", "Partner", {
        orgExternalId: id("E0NORTHWIND"),
        email: `ana@${BRANDS.northwind.domain}`,
        timeZone: "Europe/Madrid",
      }),
      ...PARTNERS.map(({ contact: [memberId, name, title], domain, org }) =>
        person(memberId, name, title, {
          orgExternalId: id(org),
          email: `${name.split(" ")[0]?.toLowerCase()}@${domain}`,
        })
      ),
      {
        ...appMember("U0AUTUMNBILL", BILLING_APP),
        avatarUrl: LOGOS.brindle,
      },
      { ...appMember("U0GITHUB", "GitHub"), avatarUrl: LOGOS.github },
      { ...appMember("USLACKBOT", "Slackbot"), kind: "system" },
    ],
    emoji: [
      {
        name: COMPANY.slug,
        url: LOGOS.brindle,
        aliasFor: null,
      },
      { name: "shipit", url: null, aliasFor: "squirrel" },
    ],
    conversations: [
      conversation(
        {
          externalId: id("C0GENERAL"),
          kind: "channel",
          name: "general",
          purpose: "Company-wide announcements",
        },
        { memberIds: TEAM, lastReadId: readThrough(general), messages: general }
      ),
      conversation(
        {
          externalId: id("C0DESIGN"),
          kind: "channel",
          name: "design",
          purpose: "Product, design reviews and the Northwind pilot",
          topic: "Reviews, crits and anything with pixels in it",
          tabs: [
            { kind: "canvas", label: "Pilot plan", fileId: PILOT_PLAN_FILE.id },
            {
              kind: "list",
              label: "Q4 launch tracker",
              fileId: LAUNCH_TRACKER_FILE.id,
            },
          ],
          huddle: {
            startedAt: clock.minutesAgo(8),
            memberIds: [
              id(MEMBERS.maya),
              id(MEMBERS.daniel),
              id(MEMBERS.priya),
            ],
          },
        },
        {
          memberIds: TEAM,
          lastReadId: readThrough(design.messages, design.read),
          following: [
            ...design.following,
            ...huddle.slice(0, 1).map((root) => root.id),
          ],
          messages: [...design.messages, ...huddle],
        }
      ),
      conversation(
        {
          externalId: id("C0ENG"),
          kind: "channel",
          name: "eng",
          purpose: "Engineering, deploys and incidents",
        },
        {
          memberIds: TEAM,
          lastReadId: readThrough(eng.messages),
          messages: [...eng.messages, ...engHuddle(clock)],
        }
      ),
      conversation(
        {
          externalId: id("C0BILLING"),
          kind: "channel",
          name: "billing-approvals",
          purpose: `Refunds, plan changes and limit overrides from ${BILLING_APP}`,
        },
        {
          memberIds: [
            MEMBERS.charlie,
            MEMBERS.priya,
            MEMBERS.sarah,
            MEMBERS.tom,
          ].map(id),
          lastReadId: readThrough(billing.messages, billing.read),
          following: billing.following,
          messages: billing.messages,
        }
      ),
      conversation(
        {
          externalId: id("C0CUSTOMERS"),
          kind: "channel",
          name: "customers",
          purpose: "Customer escalations and wins",
        },
        {
          memberIds: TEAM,
          lastReadId: readThrough(customers, clock.daysAgo(1)),
          messages: [...customers, ...customersHuddle(clock)],
        }
      ),
      conversation(
        {
          externalId: id("C0LEADERSHIP"),
          kind: "private",
          name: "leadership",
          purpose: "Founders and leads",
        },
        {
          memberIds: [MEMBERS.charlie, MEMBERS.tom, MEMBERS.sarah].map(id),
          lastReadId: readThrough(leadership),
          messages: leadership,
        }
      ),
      conversation(
        {
          externalId: id("C0NORTHWIND"),
          kind: "channel",
          name: "ext-northwind",
          shared: "external",
          purpose: `${COMPANY.name} and Northwind`,
        },
        {
          memberIds: [MEMBERS.charlie, MEMBERS.maya, MEMBERS.ana].map(id),
          lastReadId: readThrough(northwind, clock.daysAgo(1)),
          messages: [...northwind, ...northwindHuddle(clock)],
        }
      ),
      ...PARTNERS.map((partner) => {
        const messages = [
          say(
            clock.minutesAgo(partner.minutesAgo),
            by(partner.contact[0]),
            plain(partner.line)
          ),
        ];
        return conversation(
          {
            externalId: id(partner.channel),
            kind: "channel",
            name: `ext-${partnerSlug(partner.name)}`,
            shared: "external",
            purpose: `${COMPANY.name} and ${partner.name}`,
          },
          {
            memberIds: [MEMBERS.charlie, partner.contact[0]].map(id),
            lastReadId: readThrough(messages),
            messages,
          }
        );
      }),
      dm(MEMBERS.maya, [
        say(
          clock.daysAgo(5, 30),
          by(MEMBERS.maya),
          plain("Can you look at the pilot deck before Thursday?")
        ),
        say(clock.daysAgo(5, 20), by(MEMBERS.charlie), plain("Yes, tonight.")),
      ]),
      dm(MEMBERS.daniel, [
        say(
          clock.daysAgo(5, 90),
          by(MEMBERS.daniel),
          plain("Pushed the export fix, sandbox only for now.")
        ),
      ]),
      dm(MEMBERS.priya, [
        say(
          clock.daysAgo(5, 150),
          by(MEMBERS.priya),
          plain("Sent you the new onboarding copy.")
        ),
      ]),
      conversation(
        {
          externalId: id("G0MAYADANIELPRIYA"),
          kind: "group",
          name: "Maya, Daniel, Priya",
        },
        {
          memberIds: [
            MEMBERS.charlie,
            MEMBERS.maya,
            MEMBERS.daniel,
            MEMBERS.priya,
          ].map(id),
          lastReadId: readThrough(group),
          messages: group,
        }
      ),
      dm(MEMBERS.sarah, [
        say(
          clock.daysAgo(6, 30),
          by(MEMBERS.sarah),
          plain("Harbor wants the export by Friday. Is that realistic?")
        ),
      ]),
      dm(MEMBERS.ana, [
        say(
          clock.daysAgo(14, 30),
          by(MEMBERS.ana),
          plain("Great meeting you at the summit.")
        ),
      ]),
      dm(
        MEMBERS.charlie,
        [
          say(
            clock.daysAgo(2, 10),
            by(MEMBERS.charlie),
            plain("Send Northwind the pilot metrics")
          ),
        ],
        "self"
      ),
    ],
    presence: [
      { memberId: id(MEMBERS.maya), state: "active" },
      { memberId: id(MEMBERS.daniel), state: "active" },
      { memberId: id(MEMBERS.priya), state: "away" },
      { memberId: id(MEMBERS.sarah), state: "active" },
    ],
  };
};
