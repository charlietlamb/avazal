import { describe, expect, test } from "bun:test";
import { SmartLabelId } from "@avazal/schema/mail-ai";
import { type MailTarget, patchSearch } from "@/mail/mail-navigation";
import {
  type MailSearchInput,
  mailView,
  validateMailSearch,
} from "@/mail/mail-search";

const parse = (input: Record<string, unknown>) =>
  validateMailSearch(input as unknown as MailSearchInput);

const patch = (
  target: MailTarget,
  search: Record<string, unknown>
): Record<string, unknown> => patchSearch(target)(search);

const investors = SmartLabelId.make("slbl_investors");
const customers = SmartLabelId.make("slbl_customers");

describe("validateMailSearch", () => {
  test("keeps a well formed label id", () => {
    expect(parse({ tab: "updates", label: "slbl_investors" })).toEqual({
      tab: "updates",
      label: investors,
    });
  });

  test("drops a label id without the slbl_ prefix", () => {
    expect(parse({ label: "investors" })).toEqual({ tab: "needs_reply" });
  });

  test("keeps the drafts folder and drops an unknown folder", () => {
    expect([parse({ folder: "drafts" }), parse({ folder: "sent" })]).toEqual([
      { tab: "needs_reply", folder: "drafts" },
      { tab: "needs_reply" },
    ]);
  });
});

describe("mailView", () => {
  test("a label wins over the tab", () => {
    expect(
      mailView(parse({ tab: "updates", label: "slbl_investors" }))
    ).toEqual({ label: investors });
  });

  test("the drafts folder wins over a label and the tab", () => {
    expect(
      mailView(
        parse({ tab: "updates", label: "slbl_investors", folder: "drafts" })
      )
    ).toEqual({ folder: "drafts" });
  });

  test("falls back to the tab", () => {
    expect(mailView(parse({ tab: "waiting" }))).toEqual({ tab: "waiting" });
  });
});

describe("patchSearch", () => {
  const prev: Record<string, unknown> = {
    tab: "needs_reply",
    label: investors,
    thread: "mthr_maya",
  };

  test("choosing a tab leaves the label view", () => {
    expect(patch({ tab: "updates" }, prev)).toEqual({
      tab: "updates",
      label: undefined,
      thread: undefined,
    });
  });

  test("choosing a label closes the open thread", () => {
    expect(patch({ label: customers }, prev)).toEqual({
      tab: "needs_reply",
      label: customers,
      thread: undefined,
    });
  });

  test("opening a thread keeps the label view", () => {
    expect(patch({ thread: "mthr_james" }, prev)).toEqual({
      tab: "needs_reply",
      label: investors,
      thread: "mthr_james",
    });
  });

  test("opening the drafts folder leaves the label view and closes the thread", () => {
    expect(patch({ folder: "drafts" }, prev)).toEqual({
      tab: "needs_reply",
      label: undefined,
      folder: "drafts",
      thread: undefined,
    });
  });

  test("choosing a tab leaves the drafts folder", () => {
    const drafts: Record<string, unknown> = {
      tab: "needs_reply",
      folder: "drafts",
    };
    expect(patch({ tab: "waiting" }, drafts)).toEqual({
      tab: "waiting",
      label: undefined,
      folder: undefined,
      thread: undefined,
    });
  });

  test("composing closes the open thread and keeps the view", () => {
    expect(patch({ compose: "new" }, prev)).toEqual({
      tab: "needs_reply",
      label: investors,
      thread: undefined,
      compose: "new",
    });
  });

  test("opening a thread or a view leaves compose", () => {
    const composing: Record<string, unknown> = {
      tab: "needs_reply",
      compose: "new",
    };
    expect([
      patch({ thread: "mthr_james" }, composing),
      patch({ folder: "drafts" }, composing),
    ]).toEqual([
      { tab: "needs_reply", thread: "mthr_james", compose: undefined },
      {
        tab: "needs_reply",
        folder: "drafts",
        label: undefined,
        thread: undefined,
        compose: undefined,
      },
    ]);
  });
});
