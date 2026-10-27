import { describe, expect, test } from "bun:test";
import { ConversationId, ExternalId } from "@avazal/schema/chat-ids";
import type { ChatMessage } from "@avazal/schema/chat-message";
import { DEFAULT_CHAT_PREFERENCES } from "@avazal/schema/chat-saved";
import {
  keywordHit,
  type NoticeCandidate,
  type NotifyContext,
  noticesFor,
  noticeText,
  parseKeywords,
} from "@/chat/notify-rules";

const design = ConversationId.make("chcv_design");
const maya = ConversationId.make("chcv_d0maya");
const me = ExternalId.make("U0ME");
const SINCE = new Date("2026-10-21T10:00:00Z");

const message = (
  id: string,
  text: string,
  {
    author = "U0MAYA",
    conversationId = design,
    rootId = null,
    sentAt = "2026-10-21T10:05:00Z",
  }: {
    readonly author?: string;
    readonly conversationId?: ConversationId;
    readonly rootId?: string | null;
    readonly sentAt?: string;
  } = {}
): ChatMessage => ({
  conversationId,
  id: ExternalId.make(id),
  sentAt: new Date(sentAt),
  author: { _tag: "Member", memberId: ExternalId.make(author) },
  kind: "message",
  system: null,
  content: {
    blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text }] }],
  },
  attachments: [],
  thread:
    rootId === null
      ? null
      : {
          rootId: ExternalId.make(rootId),
          replyCount: 0,
          replyMemberIds: [],
          latestReplyAt: null,
          broadcast: false,
          locked: false,
          following: true,
          rootPreview: null,
        },
  editedAt: null,
  restricted: null,
  files: [],
  reactions: [],
  pinned: false,
  deletedAt: null,
});

const context = (overrides: Partial<NotifyContext> = {}): NotifyContext => ({
  focused: null,
  me,
  muted: new Set(),
  prefs: DEFAULT_CHAT_PREFERENCES,
  seen: new Set(),
  since: SINCE,
  ...overrides,
});

const reasons = (
  candidates: readonly NoticeCandidate[],
  overrides: Partial<NotifyContext> = {}
) =>
  noticesFor(candidates, context(overrides)).map(
    (notice) => `${notice.message.id}:${notice.reason}`
  );

describe("noticesFor", () => {
  test("mentions and DMs newer than the last seen item notify", () => {
    expect(
      reasons([
        { kind: "mention", message: message("1", "@charlie look") },
        {
          kind: "dm",
          message: message("2", "hey", { conversationId: maya }),
        },
        {
          kind: "mention",
          message: message("3", "old", { sentAt: "2026-10-21T09:00:00Z" }),
        },
        { kind: "reaction", message: message("4", "liked") },
      ])
    ).toEqual(["1:mention", "2:dm"]);
  });

  test("dedupes by message id and skips ones already shown or mine", () => {
    const mention = { kind: "mention", message: message("1", "hi") } as const;
    expect(
      reasons(
        [
          mention,
          mention,
          { kind: "dm", message: message("2", "x") },
          { kind: "dm", message: message("3", "mine", { author: "U0ME" }) },
        ],
        { seen: new Set(["2"]) }
      )
    ).toEqual(["1:mention"]);
  });

  test("skips the conversation that is focused and visible", () => {
    expect(
      reasons(
        [
          { kind: "mention", message: message("1", "here") },
          {
            kind: "reply",
            message: message("2", "in thread", { rootId: "9" }),
          },
          {
            kind: "dm",
            message: message("3", "elsewhere", { conversationId: maya }),
          },
        ],
        { focused: { conversationId: design, threadRootId: null } }
      )
    ).toEqual(["3:dm"]);
    expect(
      reasons(
        [
          { kind: "mention", message: message("1", "stream") },
          { kind: "reply", message: message("2", "thread", { rootId: "9" }) },
        ],
        {
          focused: {
            conversationId: design,
            threadRootId: ExternalId.make("9"),
          },
        }
      )
    ).toEqual(["1:mention"]);
  });

  test("thread replies follow the threadReplies preference unless a keyword hits", () => {
    const candidates: readonly NoticeCandidate[] = [
      { kind: "reply", message: message("1", "sounds good", { rootId: "9" }) },
      { kind: "reply", message: message("2", "Refund sent", { rootId: "9" }) },
    ];
    expect(reasons(candidates)).toEqual(["1:reply", "2:reply"]);
    expect(
      reasons(candidates, {
        prefs: {
          ...DEFAULT_CHAT_PREFERENCES,
          threadReplies: false,
          keywords: ["refund"],
        },
      })
    ).toEqual(["2:keyword"]);
  });

  test("plain messages notify on keywords, or on everything when asked", () => {
    const candidates: readonly NoticeCandidate[] = [
      { kind: "message", message: message("1", "Northwind is live") },
      { kind: "message", message: message("2", "lunch?") },
      {
        kind: "message",
        message: message("3", "muted chatter", {
          conversationId: ConversationId.make("chcv_random"),
        }),
      },
    ];
    const keywords = ["northwind"];
    expect(
      reasons(candidates, {
        prefs: { ...DEFAULT_CHAT_PREFERENCES, keywords },
      })
    ).toEqual(["1:keyword"]);
    expect(
      reasons(candidates, {
        muted: new Set([ConversationId.make("chcv_random")]),
        prefs: { ...DEFAULT_CHAT_PREFERENCES, keywords, notifyAbout: "all" },
      })
    ).toEqual(["1:keyword", "2:message"]);
  });

  test("nothing notifies when desktop notifications are off or set to nothing", () => {
    const candidates: readonly NoticeCandidate[] = [
      { kind: "dm", message: message("1", "hi") },
    ];
    expect(
      reasons(candidates, {
        prefs: { ...DEFAULT_CHAT_PREFERENCES, desktopNotifications: false },
      })
    ).toEqual([]);
    expect(
      reasons(candidates, {
        prefs: { ...DEFAULT_CHAT_PREFERENCES, notifyAbout: "nothing" },
      })
    ).toEqual([]);
  });
});

describe("keywords", () => {
  test("match whole words, ignoring case", () => {
    expect(keywordHit("The OUTAGE is over", ["outage"])).toBe(true);
    expect(keywordHit("refunded already", ["refund"])).toBe(false);
    expect(keywordHit("ping #ops now", ["#ops"])).toBe(true);
    expect(keywordHit("anything", [" ", ""])).toBe(false);
  });

  test("parse from a comma separated field", () => {
    expect(parseKeywords("northwind, refund ,, outage ")).toEqual([
      "northwind",
      "refund",
      "outage",
    ]);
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
