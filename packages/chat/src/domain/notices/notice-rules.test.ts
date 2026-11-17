import { describe, expect, test } from "bun:test";
import { ExternalId } from "@avazal/schema/chat/ids";
import { DEFAULT_CHAT_PREFERENCES } from "@avazal/schema/chat/messages/saved";
import { Option } from "effect";
import {
  followSlack,
  keywordHit,
  type NoticeFacts,
  type NoticeRules,
  noticeReason,
  noticeText,
} from "./notice-rules";

const x = ExternalId.make;

const NOW = new Date("2026-11-05T10:00:00Z");

const facts = (overrides: Partial<NoticeFacts> = {}): NoticeFacts => ({
  authorId: "U0MAYA",
  conversationId: "C0GENERAL",
  deleted: false,
  direct: false,
  edited: false,
  followedReply: false,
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
  levels: new Map(),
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
      followedReply: true,
      reply: true,
      text: "Refund sent",
    });
    expect(noticeReason(reply, rules())).toBe("reply");
    expect(
      noticeReason(reply, rules({ threadReplies: false, keywords: ["refund"] }))
    ).toBe("keyword");
    expect(noticeReason(reply, rules({ threadReplies: false }))).toBeNull();
  });

  test("everything mode skips muted conversations, keywords still notify there", () => {
    const all = rules({ notifyAbout: "all", keywords: ["northwind"] });
    expect(noticeReason(facts(), all)).toBe("message");
    expect(noticeReason(facts({ muted: true }), all)).toBeNull();
    expect(
      noticeReason(facts({ muted: true, text: "Northwind is live" }), all)
    ).toBe("keyword");
  });

  test("nothing notifies when notifications are off, set to nothing, or paused", () => {
    const dm = facts({ direct: true });
    expect(noticeReason(dm, rules({ desktopNotifications: false }))).toBeNull();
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

  test("a muted channel still notifies direct mentions and followed replies, not @channel", () => {
    const muted = rules({ notifyAbout: "all" });
    expect(noticeReason(facts({ muted: true, mention: "direct" }), muted)).toBe(
      "mention"
    );
    expect(
      noticeReason(facts({ muted: true, mention: "broadcast" }), muted)
    ).toBeNull();
    expect(
      noticeReason(
        facts({ muted: true, reply: true, followedReply: true }),
        muted
      )
    ).toBe("reply");
    expect(noticeReason(facts({ mention: "broadcast" }), rules())).toBe(
      "mention"
    );
  });

  test("a muted DM does not notify", () => {
    expect(
      noticeReason(facts({ direct: true, muted: true }), rules())
    ).toBeNull();
  });

  test("a channel's own level overrides the workspace level", () => {
    const levels = new Map([["C0GENERAL", "all" as const]]);
    expect(noticeReason(facts(), rules({}, { levels }))).toBe("message");
    const silenced = rules(
      { notifyAbout: "all" },
      { levels: new Map([["C0GENERAL", "nothing" as const]]) }
    );
    expect(noticeReason(facts({ mention: "direct" }), silenced)).toBeNull();
    expect(noticeReason(facts({ conversationId: "C0OTHER" }), silenced)).toBe(
      "message"
    );
  });
});

describe("followSlack", () => {
  test("Slack's settings replace Avazal's when the sidebar import carries them", () => {
    const prefs = rules().prefs;
    expect(followSlack(prefs, Option.none())).toEqual({
      prefs,
      levels: new Map(),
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
    expect(followed.levels.get("C0GENERAL")).toBe("nothing");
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
        author: "Maya Chen",
        place: "#design",
        preview: " Can you look? ",
        reason: "mention",
        showPreview: true,
      })
    ).toEqual({ title: "Maya Chen in #design", body: "Can you look?" });
    expect(
      noticeText({
        author: "Maya Chen",
        place: "Maya Chen",
        preview: "secret",
        reason: "dm",
        showPreview: false,
      })
    ).toEqual({ title: "Maya Chen", body: "New message" });
    expect(
      noticeText({
        author: "Daniel Ortiz",
        place: "#billing-approvals",
        preview: "done",
        reason: "reply",
        showPreview: true,
      }).title
    ).toBe("Daniel Ortiz replied in #billing-approvals");
  });
});
