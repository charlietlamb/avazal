import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import { DEFAULT_CHAT_PREFERENCES } from "@avazal/schema/chat/messages/saved";
import {
  DEFAULT_NOTICE_SETTINGS,
  type NoticeChannels,
  type NoticeKind,
  type NoticeRoute,
} from "@avazal/schema/chat/notices/notice-settings";
import { FastCheck, Option } from "effect";
import {
  followSlack,
  keywordHit,
  messageNoticeRoute,
  type NoticeFacts,
  type NoticeRules,
  noticeReason,
  noticeText,
  routeFor,
  systemActivity,
} from "./notice-rules";

describe("routeFor", () => {
  const prefs = (
    kind: NoticeKind,
    channels: Partial<NoticeChannels>,
    desktopNotifications = true
  ) => ({
    desktopNotifications,
    notices: {
      ...DEFAULT_NOTICE_SETTINGS,
      [kind]: { ...DEFAULT_NOTICE_SETTINGS[kind], ...channels },
    },
  });

  test.each([
    [
      "desktop and in app",
      { desktop: true, inApp: true },
      true,
      false,
      { delivery: "native", inApp: true },
    ],
    [
      "desktop only",
      { desktop: true, inApp: false },
      true,
      false,
      { delivery: "native", inApp: false },
    ],
    [
      "in app only",
      { desktop: false, inApp: true },
      true,
      false,
      { delivery: "inApp", inApp: true },
    ],
    [
      "master switch off falls back to in app",
      { desktop: true, inApp: true },
      false,
      false,
      { delivery: "inApp", inApp: true },
    ],
    [
      "master switch off and no in app",
      { desktop: true, inApp: false },
      false,
      false,
      null,
    ],
    ["both off", { desktop: false, inApp: false }, true, false, null],
    ["Slack open and left to Slack", { slackOpen: false }, true, true, null],
    [
      "Slack open and notify in both",
      { slackOpen: true },
      true,
      true,
      { delivery: "native", inApp: true },
    ],
  ] as const)("%s", (_, channels, desktop, slackOpen, expected) => {
    expect(routeFor("dm", prefs("dm", channels, desktop), slackOpen)).toEqual(
      expected
    );
  });

  test("Slack being open never silences Avazal-only kinds", () => {
    expect(routeFor("reminder", prefs("reminder", {}), true)).toEqual({
      delivery: "native",
      inApp: true,
    });
  });
});

const x = ExternalId.make;

const NOW = new Date("2026-11-05T10:00:00Z");

const facts = (overrides: Partial<NoticeFacts> = {}): NoticeFacts => ({
  authorId: "U0MAYA",
  comment: null,
  conversationId: "C0GENERAL",
  deleted: false,
  direct: false,
  edited: false,
  threadFollowing: null,
  mention: null,
  muted: false,
  reply: false,
  text: "hello",
  ...overrides,
});

const rules = (
  prefs: Partial<NoticeRules["prefs"]> = {},
  overrides: Partial<NoticeRules> = {}
): NoticeRules => ({
  dndUntil: null,
  channels: new Map(),
  me: "U0ME",
  now: NOW,
  prefs: { ...DEFAULT_CHAT_PREFERENCES, ...prefs },
  ...overrides,
});

describe("noticeReason", () => {
  test("DMs and mentions notify by default, plain channel messages do not", () => {
    expect(noticeReason(facts({ direct: true }), rules())).toBe("dm");
    expect(noticeReason(facts({ mention: "direct" }), rules())).toBe("mention");
    expect(noticeReason(facts(), rules())).toBeNull();
  });

  test("an edit that adds a mention does not notify, as in Slack", () => {
    expect(
      noticeReason(facts({ mention: "direct", edited: true }), rules())
    ).toBeNull();
  });

  test("my own messages and deleted ones never notify", () => {
    expect(
      noticeReason(facts({ direct: true, authorId: "U0ME" }), rules())
    ).toBeNull();
    expect(
      noticeReason(facts({ mention: "direct", deleted: true }), rules())
    ).toBeNull();
  });

  test("followed thread replies follow threadReplies unless a keyword hits", () => {
    const reply = facts({
      threadFollowing: true,
      reply: true,
      text: "Refund sent",
    });
    expect(noticeReason(reply, rules())).toBe("reply");
    expect(
      noticeReason(reply, rules({ threadReplies: false, keywords: ["refund"] }))
    ).toBe("keyword");
    expect(noticeReason(reply, rules({ threadReplies: false }))).toBeNull();
  });

  test("one-to-one DM threads notify by default, but group DMs require a follow", () => {
    const dmReply = facts({ direct: true, reply: true });
    const groupReply = { ...dmReply, groupDm: true };
    expect(noticeReason(dmReply, rules())).toBe("reply");
    expect(noticeReason(groupReply, rules())).toBeNull();
    expect(
      noticeReason({ ...groupReply, threadFollowing: true }, rules())
    ).toBe("reply");
    expect(noticeReason(dmReply, rules({ threadReplies: false }))).toBeNull();
  });

  test("a group DM's follow-all setting enables replies independently of its mentions-only setting", () => {
    const conversationId = x("G0GROUP");
    const groupMessage = facts({ conversationId, direct: true, groupDm: true });
    const reply = { ...groupMessage, reply: true };
    const settings = (notifyAbout: "mentions" | "nothing") =>
      rules(
        { notifyAbout: "all" },
        {
          channels: new Map([
            [
              conversationId,
              { conversationId, followAllThreads: true, notifyAbout },
            ],
          ]),
          groupDmNotifyAbout: "all",
        }
      );
    const mentionsOnly = settings("mentions");
    expect(noticeReason(groupMessage, mentionsOnly)).toBeNull();
    expect(noticeReason(reply, mentionsOnly)).toBe("reply");
    expect(
      noticeReason({ ...reply, threadFollowing: false }, mentionsOnly)
    ).toBeNull();
    expect(
      noticeReason(
        { ...reply, threadFollowing: false, mention: "direct" },
        mentionsOnly
      )
    ).toBe("mention");
    expect(
      noticeReason({ ...reply, mention: "direct" }, settings("nothing"))
    ).toBeNull();
  });

  test("an unfollow overrides reply defaults and keywords but not direct mentions", () => {
    const reply = facts({
      reply: true,
      text: "Outage",
      threadFollowing: false,
    });
    const base = rules({ keywords: ["outage"] });
    const followAll = {
      ...base,
      ...followSlack(
        base.prefs,
        Option.some({
          channels: [
            { conversationId: x("C0GENERAL"), followAllThreads: true },
          ],
        })
      ),
    };
    expect(noticeReason(reply, followAll)).toBeNull();
    expect(noticeReason({ ...reply, direct: true }, base)).toBeNull();
    for (const threadFollowing of [false, true]) {
      expect(
        noticeReason(
          { ...reply, mention: "direct", threadFollowing },
          followAll
        )
      ).toBe("mention");
    }
  });

  test("a list comment notifies like a channel message, its placeholder root never does", () => {
    const all = rules({ notifyAbout: "all" });
    expect(noticeReason(facts({ comment: "root" }), all)).toBeNull();
    expect(noticeReason(facts({ comment: "reply", reply: true }), all)).toBe(
      "message"
    );
    expect(
      noticeReason(facts({ comment: "reply", reply: true }), rules())
    ).toBeNull();
  });

  test("everything mode skips muted conversations, even with a keyword", () => {
    const all = rules({ notifyAbout: "all", keywords: ["northwind"] });
    expect(noticeReason(facts(), all)).toBe("message");
    expect(noticeReason(facts({ muted: true }), all)).toBeNull();
    expect(
      noticeReason(facts({ muted: true, text: "Northwind is live" }), all)
    ).toBeNull();
  });

  test("nothing notifies when set to nothing or paused", () => {
    const dm = facts({ direct: true });
    expect(noticeReason(dm, rules({ notifyAbout: "nothing" }))).toBeNull();
    expect(
      noticeReason(
        dm,
        rules({}, { dndUntil: new Date("2026-11-05T11:00:00Z") })
      )
    ).toBeNull();
    expect(
      noticeReason(
        dm,
        rules({}, { dndUntil: new Date("2026-11-05T09:00:00Z") })
      )
    ).toBe("dm");
  });

  test("replies in threads I don't follow never notify, even in everything mode or with a keyword", () => {
    const quiet = facts({ reply: true, text: "Northwind" });
    expect(
      noticeReason(
        quiet,
        rules({ notifyAbout: "all", keywords: ["northwind"] })
      )
    ).toBeNull();
  });

  test("a muted channel suppresses mentions and followed replies", () => {
    const muted = rules({ notifyAbout: "all" });
    expect(
      noticeReason(facts({ muted: true, mention: "direct" }), muted)
    ).toBeNull();
    expect(
      noticeReason(facts({ muted: true, mention: "broadcast" }), muted)
    ).toBeNull();
    expect(
      noticeReason(
        facts({ muted: true, reply: true, threadFollowing: true }),
        muted
      )
    ).toBeNull();
    expect(noticeReason(facts({ mention: "broadcast" }), rules())).toBe(
      "mention"
    );
  });

  test("a thread broadcast does not notify as a mention", () => {
    const broadcast = facts({ mention: "broadcast", reply: true });
    expect(noticeReason(broadcast, rules())).toBeNull();
    expect(noticeReason({ ...broadcast, threadFollowing: true }, rules())).toBe(
      "reply"
    );
    expect(noticeReason({ ...broadcast, mention: "direct" }, rules())).toBe(
      "mention"
    );
  });

  test("a muted DM does not notify", () => {
    expect(
      noticeReason(facts({ direct: true, muted: true }), rules())
    ).toBeNull();
  });

  test("a channel's own level overrides the workspace level", () => {
    const conversationId = x("C0GENERAL");
    const channels = new Map([
      [conversationId, { conversationId, notifyAbout: "all" as const }],
    ]);
    expect(noticeReason(facts(), rules({}, { channels }))).toBe("message");
    const silenced = rules(
      { notifyAbout: "all" },
      {
        channels: new Map([
          [conversationId, { conversationId, notifyAbout: "nothing" }],
        ]),
      }
    );
    expect(noticeReason(facts({ mention: "direct" }), silenced)).toBeNull();
    expect(noticeReason(facts({ conversationId: "C0OTHER" }), silenced)).toBe(
      "message"
    );
  });
});

describe("followSlack", () => {
  test("fuzzes Slack and Avazal desktop toggles without changing in-app delivery", () => {
    const toggle = FastCheck.option(FastCheck.boolean(), { nil: undefined });
    FastCheck.assert(
      FastCheck.property(
        toggle,
        toggle,
        FastCheck.boolean(),
        FastCheck.boolean(),
        FastCheck.boolean(),
        (desktopPush, channelPush, master, desktop, inApp) => {
          const conversationId = x("C0GENERAL");
          const base = rules({ desktopNotifications: master });
          const prefs = followSlack(
            base.prefs,
            Option.some({
              desktopPush,
              channels: [{ conversationId, desktopPush: channelPush }],
            })
          );
          const setup = {
            ...base,
            ...prefs,
            slackOpen: false,
            notices: {
              ...DEFAULT_NOTICE_SETTINGS,
              mention: { ...DEFAULT_NOTICE_SETTINGS.mention, desktop, inApp },
            },
          };
          const route = (override: boolean | undefined): NoticeRoute | null => {
            if (master && desktop && override !== false) {
              return { delivery: "native", inApp };
            }
            return inApp ? { delivery: "inApp", inApp: true } : null;
          };
          expect(messageNoticeRoute("mention", conversationId, setup)).toEqual(
            route(channelPush ?? desktopPush)
          );
          expect(messageNoticeRoute("mention", "C0OTHER", setup)).toEqual(
            route(desktopPush)
          );
        }
      ),
      { seed: 712_388, numRuns: 300 }
    );
  });

  test("group DM defaults and exceptions do not silence one-to-one DMs", () => {
    const conversationId = x("G0EXCEPTION");
    const base = rules();
    const applied = {
      ...base,
      ...followSlack(
        base.prefs,
        Option.some({
          groupDmNotifyAbout: "mentions",
          channels: [{ conversationId, notifyAbout: "all" }],
        })
      ),
    };
    expect(noticeReason(facts({ direct: true }), applied)).toBe("dm");
    expect(
      noticeReason(facts({ direct: true, groupDm: true }), applied)
    ).toBeNull();
    expect(
      noticeReason(
        facts({ direct: true, groupDm: true, mention: "direct" }),
        applied
      )
    ).toBe("mention");
    expect(
      noticeReason(
        facts({ direct: true, groupDm: true, conversationId }),
        applied
      )
    ).toBe("dm");
  });

  test("does not let an absent Slack field overwrite local settings", () => {
    const base = rules({
      desktopNotifications: false,
      notifyAbout: "all",
      threadReplies: false,
      keywords: ["outage"],
    });
    expect(
      followSlack(base.prefs, Option.some({ channels: [] })).prefs
    ).toEqual(base.prefs);
    const cleared = followSlack(
      base.prefs,
      Option.some({ keywords: [], channels: [] })
    );
    expect(cleared.prefs).toEqual({ ...base.prefs, keywords: [] });
  });

  test("channel-specific broadcast and thread rules do not leak to other conversations", () => {
    const conversationId = x("C0GENERAL");
    const base = rules();
    const applied = {
      ...base,
      ...followSlack(
        base.prefs,
        Option.some({
          channels: [
            {
              conversationId,
              suppressBroadcasts: true,
              followAllThreads: true,
            },
          ],
        })
      ),
    };

    expect(noticeReason(facts({ mention: "broadcast" }), applied)).toBeNull();
    expect(noticeReason(facts({ mention: "direct" }), applied)).toBe("mention");
    expect(
      noticeReason(
        facts({ mention: "broadcast", conversationId: "C0OTHER" }),
        applied
      )
    ).toBe("mention");
    expect(noticeReason(facts({ reply: true }), applied)).toBe("reply");
    expect(
      noticeReason(facts({ reply: true, conversationId: "C0OTHER" }), applied)
    ).toBeNull();
    expect(
      noticeReason(facts({ reply: true }), {
        ...applied,
        prefs: { ...applied.prefs, threadReplies: false },
      })
    ).toBeNull();
  });

  test("Slack's settings replace Avazal's when the sidebar import carries them", () => {
    const prefs = rules().prefs;
    expect(followSlack(prefs, Option.none())).toEqual({
      prefs,
      channels: new Map(),
    });
    const followed = followSlack(
      prefs,
      Option.some({
        notifyAbout: "all",
        threadReplies: false,
        keywords: ["northwind"],
        channels: [{ conversationId: x("C0GENERAL"), notifyAbout: "nothing" }],
      })
    );
    expect(followed.prefs).toMatchObject({
      notifyAbout: "all",
      threadReplies: false,
      keywords: ["northwind"],
    });
    expect(followed.channels.get("C0GENERAL")?.notifyAbout).toBe("nothing");
  });
});

describe("keywordHit", () => {
  test("matches whole words, ignoring case", () => {
    expect(keywordHit("The OUTAGE is over", ["outage"])).toBe(true);
    expect(keywordHit("refunded already", ["refund"])).toBe(false);
    expect(keywordHit("ping #ops now", ["#ops"])).toBe(true);
    expect(keywordHit("anything", [" ", ""])).toBe(false);
  });
});

describe("noticeText", () => {
  test("titles by reason and hides the preview when asked", () => {
    expect(
      noticeText({
        activity: null,
        author: "Maya Chen",
        comment: false,
        place: "#design",
        preview: " Can you look? ",
        reason: "mention",
        showPreview: true,
      })
    ).toEqual({ title: "Maya Chen in #design", body: "Can you look?" });
    expect(
      noticeText({
        activity: null,
        author: "Maya Chen",
        comment: false,
        place: "Maya Chen",
        preview: "secret",
        reason: "dm",
        showPreview: false,
      })
    ).toEqual({ title: "Maya Chen", body: "New message" });
    expect(
      noticeText({
        activity: null,
        author: "Daniel Ortiz",
        comment: false,
        place: "#billing-approvals",
        preview: "done",
        reason: "reply",
        showPreview: true,
      }).title
    ).toBe("Daniel Ortiz replied in #billing-approvals");
  });

  test("says who commented and what they wrote", () => {
    const comment = {
      activity: null,
      author: "Maya Chen",
      comment: true,
      place: "#Todo",
      preview: "Shipped in 1.4",
      reason: "message",
    } as const;
    expect(noticeText({ ...comment, showPreview: true })).toEqual({
      title: "Maya Chen commented in #Todo",
      body: "Shipped in 1.4",
    });
    expect(noticeText({ ...comment, showPreview: false }).body).toBe(
      "New comment"
    );
  });

  test("titles channel activity by place and describes it in the body", () => {
    expect(
      noticeText({
        activity: "Maya Chen joined the channel",
        author: "Someone",
        comment: false,
        place: "#autumn-unit",
        preview: " has joined the channel",
        reason: "message",
        showPreview: true,
      })
    ).toEqual({ title: "#autumn-unit", body: "Maya Chen joined the channel" });
  });
});

describe("systemActivity", () => {
  const names = new Map([
    ["U0MAYA", "Maya Chen"],
    ["U0DAN", "Daniel Ortiz"],
  ]);
  const nameOf = (memberId: string) => names.get(memberId);

  test("names who joined, who added them, and who left", () => {
    expect(
      systemActivity(
        { _tag: "joined", memberId: x("U0MAYA"), inviterId: null },
        nameOf
      )
    ).toBe("Maya Chen joined the channel");
    expect(
      systemActivity(
        { _tag: "joined", memberId: x("U0MAYA"), inviterId: x("U0DAN") },
        nameOf
      )
    ).toBe("Daniel Ortiz added Maya Chen to the channel");
    expect(systemActivity({ _tag: "left", memberId: x("U0DAN") }, nameOf)).toBe(
      "Daniel Ortiz left the channel"
    );
  });

  test("falls back to plain wording before the member is known", () => {
    expect(
      systemActivity(
        { _tag: "joined", memberId: x("U0EXT"), inviterId: null },
        nameOf
      )
    ).toBe("A new member joined the channel");
    expect(
      systemActivity(
        { _tag: "joined", memberId: x("U0EXT"), inviterId: x("U0DAN") },
        nameOf
      )
    ).toBe("Daniel Ortiz added a new member to the channel");
    expect(systemActivity({ _tag: "topic", topic: "x" }, nameOf)).toBeNull();
    expect(systemActivity(null, nameOf)).toBeNull();
  });
});
