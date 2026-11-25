import { describe, expect, test } from "bun:test";
import { Option } from "effect";
import { ConversationId, ExternalId } from "../ids";
import {
  decodeNoticeFrame,
  encodeNoticeFrame,
  type Notice,
  noticeAction,
  noticePath,
  noticePlaceIn,
  rememberShown,
} from "./notice";

const design = ConversationId.make("chcv_design");

const notice = (overrides: Partial<Notice> = {}): Notice => ({
  id: "chcv_design:1.1",
  reason: "mention",
  title: "Maya in #design",
  body: "look",
  path: noticePath({
    workspaceId: "chws_a",
    conversationId: design,
    threadRootId: null,
  }),
  place: { conversationId: design, threadRootId: null },
  delivery: "native",
  inApp: false,
  at: new Date("2026-11-05T10:00:00Z"),
  ...overrides,
});

const surface = (
  overrides: Partial<Parameters<typeof noticeAction>[1]> = {}
) => ({
  attended: false,
  href: "app://avazal/chat?workspace=chws_a",
  nativeAllowed: true,
  shown: () => false,
  ...overrides,
});

describe("noticeAction", () => {
  test("shows natively when allowed and skips ones already shown", () => {
    expect(noticeAction(notice(), surface())).toBe("native");
    expect(noticeAction(notice(), surface({ shown: () => true }))).toBe("skip");
  });

  test("skips the conversation in front of an attended window only", () => {
    const here = "app://avazal/chat?workspace=chws_a&conversation=chcv_design";
    expect(
      noticeAction(notice(), surface({ attended: true, href: here }))
    ).toBe("skip");
    expect(noticeAction(notice(), surface({ href: here }))).toBe("native");
    const reply = notice({
      place: { conversationId: design, threadRootId: ExternalId.make("9") },
    });
    expect(
      noticeAction(reply, surface({ attended: true, href: `${here}&thread=8` }))
    ).toBe("native");
    expect(
      noticeAction(reply, surface({ attended: true, href: `${here}&thread=9` }))
    ).toBe("skip");
  });

  test("notices marked in app fall back to a toast, others do not", () => {
    const reminder = notice({
      reason: "reminder",
      delivery: "inApp",
      inApp: true,
    });
    expect(noticeAction(reminder, surface())).toBe("inApp");
    expect(noticeAction(notice(), surface({ nativeAllowed: false }))).toBe(
      "skip"
    );
  });

  test("a notice from a server that predates the in app flag keeps the old rule", () => {
    const legacy = (reason: Notice["reason"]) =>
      noticeAction(
        notice({ reason, inApp: undefined }),
        surface({ nativeAllowed: false })
      );
    expect(legacy("reminder")).toBe("inApp");
    expect(legacy("agent")).toBe("inApp");
    expect(legacy("mention")).toBe("skip");
  });
});

describe("notice frames and places", () => {
  test("round trip through the wire format", () => {
    const value = notice();
    expect(decodeNoticeFrame(encodeNoticeFrame(value))).toEqual(
      Option.some(value)
    );
  });

  test("the notice path opens the place it names", () => {
    const place = noticePlaceIn(
      noticePath({
        workspaceId: "chws_a",
        conversationId: design,
        threadRootId: ExternalId.make("9"),
      })
    );
    expect(place).toEqual({
      conversationId: design,
      threadRootId: ExternalId.make("9"),
    });
    expect(noticePlaceIn("/chat?workspace=chws_a")).toBeNull();
  });

  test("the shown ledger keeps the newest ids without repeats", () => {
    const many = Array.from({ length: 250 }, (_, index) => `n${index}`);
    const kept = many.reduce(rememberShown, [] as readonly string[]);
    expect(kept).toHaveLength(200);
    expect(kept.at(-1)).toBe("n249");
    expect(rememberShown(["a", "b"], "a")).toEqual(["b", "a"]);
  });
});
