import { describe, expect, test } from "bun:test";
import { DEFAULT_CHAT_PREFERENCES } from "@avazal/schema/chat/messages/saved";
import {
  keywordHit,
  type NoticeFacts,
  type NoticeRules,
  noticeReason,
  noticeText,
} from "./notice-rules";

const NOW = new Date("2026-11-05T10:00:00Z");

const facts = (overrides: Partial<NoticeFacts> = {}): NoticeFacts => ({
  authorId: "U0MAYA",
  deleted: false,
  direct: false,
  followedReply: false,
  mentioned: false,
  muted: false,
  text: "hello",
  ...overrides,
});

const rules = (
  prefs: Partial<NoticeRules["prefs"]> = {},
  overrides: Partial<NoticeRules> = {}
): NoticeRules => ({
  dndUntil: null,
  me: "U0ME",
  now: NOW,
  prefs: { ...DEFAULT_CHAT_PREFERENCES, ...prefs },
  ...overrides,
});

describe("noticeReason", () => {
  test("DMs and mentions notify by default, plain channel messages do not", () => {
    expect(noticeReason(facts({ direct: true }), rules())).toBe("dm");
    expect(noticeReason(facts({ mentioned: true }), rules())).toBe("mention");
    expect(noticeReason(facts(), rules())).toBeNull();
  });

  test("my own messages and deleted ones never notify", () => {
    expect(
      noticeReason(facts({ direct: true, authorId: "U0ME" }), rules())
    ).toBeNull();
    expect(
      noticeReason(facts({ mentioned: true, deleted: true }), rules())
    ).toBeNull();
  });

  test("followed thread replies follow threadReplies unless a keyword hits", () => {
    const reply = facts({ followedReply: true, text: "Refund sent" });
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
