import { describe, expect, test } from "bun:test";
import { ComposeDraftId } from "@avazal/schema/mail/ai";
import { OutboxId } from "@avazal/schema/mail/sending/outbox";
import type { MailSearchInput } from "@/mail/data/mail-search";
import { parseMailRoute } from "@/mail/state/mail-route";

const route = (search: Record<string, unknown>) =>
  parseMailRoute(search as unknown as MailSearchInput);

describe("parseMailRoute", () => {
  test("a tab with nothing open", () => {
    expect(route({ tab: "other" })).toEqual({
      view: { tab: "other" },
      threadId: null,
      compose: null,
      sendId: null,
    });
  });

  test("an open thread in the drafts folder", () => {
    expect(route({ folder: "drafts", thread: "mthr_maya" })).toEqual({
      view: { folder: "drafts" },
      threadId: "mthr_maya",
      compose: null,
      sendId: null,
    });
  });

  test("an unknown tab falls back to Needs reply and an empty thread is closed", () => {
    expect(route({ tab: "not-a-tab", thread: "" })).toEqual({
      view: { tab: "needs_reply" },
      threadId: null,
      compose: null,
      sendId: null,
    });
  });

  test("ignores search params it does not own, like the dev preview state", () => {
    expect(route({ tab: "updates", state: "loading" })).toEqual({
      view: { tab: "updates" },
      threadId: null,
      compose: null,
      sendId: null,
    });
  });

  test("compose carries its draft and opens no thread", () => {
    expect(route({ compose: "mcmp_1", thread: "mthr_maya" })).toEqual({
      view: { tab: "needs_reply" },
      threadId: null,
      compose: ComposeDraftId.make("mcmp_1"),
      sendId: null,
    });
  });

  test("the scheduled folder opens a scheduled send, and send means nothing elsewhere", () => {
    expect([
      route({ folder: "scheduled", send: "mout_1" }),
      route({ tab: "updates", send: "mout_1" }).sendId,
      route({ folder: "scheduled", send: "mthr_maya" }).sendId,
    ]).toEqual([
      {
        view: { scheduled: true },
        threadId: null,
        compose: null,
        sendId: OutboxId.make("mout_1"),
      },
      null,
      null,
    ]);
  });

  test("a new compose and an unknown compose id", () => {
    expect([
      route({ folder: "drafts", compose: "new" }).compose,
      route({ compose: "mthr_maya" }).compose,
    ]).toEqual(["new", null]);
  });
});
