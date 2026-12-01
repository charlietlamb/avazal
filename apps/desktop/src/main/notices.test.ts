import { describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ConversationId } from "@avazal/schema/chat/ids";
import type { Notice } from "@avazal/schema/chat/notices/notice";
import type { CookieJar } from "./auth/cookie-jar";
import { startNotices } from "./notices";

const notice = (id: string): Notice => ({
  id,
  reason: "mention",
  title: "Maya in #design",
  body: "look",
  path: "/chat",
  place: {
    conversationId: ConversationId.make("chcv_design"),
    threadRootId: null,
  },
  delivery: "native",
  inApp: false,
  at: new Date(0),
});

const surface = () => {
  const closed: string[] = [];
  const notices = startNotices({
    apiUrl: "http://127.0.0.1:9",
    jar: new Promise<CookieJar>(() => undefined),
    native: true,
    shownFile: join(mkdtempSync(join(tmpdir(), "notices-")), "shown.json"),
    window: () => null,
    deliverInApp: () => undefined,
    showNative: ({ id }) => ({ close: () => closed.push(id) }),
  });
  return { closed, notices };
};

describe("startNotices", () => {
  test("a retraction closes the native notification it names, once", () => {
    const { closed, notices } = surface();
    notices.deliver(notice("a"));
    notices.deliver(notice("b"));
    notices.deliver({ _tag: "NoticeRetracted", id: "a" });
    notices.deliver({ _tag: "NoticeRetracted", id: "a" });
    notices.deliver({ _tag: "NoticeRetracted", id: "unknown" });
    expect(closed).toEqual(["a"]);
    notices.stop();
  });
});
