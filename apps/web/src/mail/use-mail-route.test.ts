import { describe, expect, test } from "bun:test";
import { DraftId, ThreadId } from "@avazal/schema/mail";
import { parseMailRoute } from "@/mail/use-mail-route";

describe("parseMailRoute", () => {
  test("a view with nothing open", () => {
    expect(parseMailRoute("/mail/waiting", {})).toEqual({
      view: "waiting",
      threadId: null,
      composing: false,
      draftId: null,
    });
  });

  test("an open thread", () => {
    expect(parseMailRoute("/mail/needs-reply/thr_partner_meeting", {})).toEqual(
      {
        view: "needs-reply",
        threadId: ThreadId.make("thr_partner_meeting"),
        composing: false,
        draftId: null,
      }
    );
  });

  test("compose carries its draft and opens no thread", () => {
    expect(
      parseMailRoute("/mail/updates/compose", { draft: "drf_local_1" })
    ).toEqual({
      view: "updates",
      threadId: null,
      composing: true,
      draftId: DraftId.make("drf_local_1"),
    });
  });

  test("an unknown view falls back to needs reply", () => {
    expect(parseMailRoute("/mail", {}).view).toBe("needs-reply");
  });
});
