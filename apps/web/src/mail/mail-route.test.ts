import { describe, expect, test } from "bun:test";
import { SmartLabelId } from "@avazal/schema/mail-ai";
import { parseMailRoute } from "@/mail/mail-route";
import type { MailSearchInput } from "@/mail/mail-search";

const route = (search: Record<string, unknown>) =>
  parseMailRoute(search as unknown as MailSearchInput);

describe("parseMailRoute", () => {
  test("a tab with nothing open", () => {
    expect(route({ tab: "waiting" })).toEqual({
      view: { tab: "waiting" },
      threadId: null,
    });
  });

  test("an open thread in a label view", () => {
    expect(route({ label: "slbl_investors", thread: "mthr_maya" })).toEqual({
      view: { label: SmartLabelId.make("slbl_investors") },
      threadId: "mthr_maya",
    });
  });

  test("an open thread in the drafts folder", () => {
    expect(route({ folder: "drafts", thread: "mthr_maya" })).toEqual({
      view: { folder: "drafts" },
      threadId: "mthr_maya",
    });
  });

  test("an unknown tab falls back to Needs reply and an empty thread is closed", () => {
    expect(route({ tab: "not-a-tab", thread: "" })).toEqual({
      view: { tab: "needs_reply" },
      threadId: null,
    });
  });

  test("ignores search params it does not own, like the dev preview state", () => {
    expect(route({ tab: "updates", state: "loading" })).toEqual({
      view: { tab: "updates" },
      threadId: null,
    });
  });
});
