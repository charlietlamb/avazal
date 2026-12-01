import { describe, expect, test } from "bun:test";
import {
  type MailSearchInput,
  mailView,
  validateMailSearch,
} from "@/mail/data/mail-search";
import { type MailTarget, patchSearch } from "@/mail/state/mail-navigation";

const parse = (input: Record<string, unknown>) =>
  validateMailSearch(input as unknown as MailSearchInput);

const patch = (
  target: MailTarget,
  search: Record<string, unknown>
): Record<string, unknown> => patchSearch(target)(search);

describe("validateMailSearch", () => {
  test("keeps the drafts and sent folders and drops an unknown folder", () => {
    expect([
      parse({ folder: "drafts" }),
      parse({ folder: "sent" }),
      parse({ folder: "archive" }),
    ]).toEqual([
      { tab: "needs_reply", folder: "drafts" },
      { tab: "needs_reply", folder: "sent" },
      { tab: "needs_reply" },
    ]);
  });
});

describe("the mailbox param", () => {
  test("scopes a tab and is dropped for folders and empty values", () => {
    expect([
      mailView(parse({ tab: "updates", mailbox: "macc_work" })),
      parse({ folder: "sent", mailbox: "macc_work" }),
      parse({ mailbox: "" }),
    ]).toEqual([
      { tab: "updates", mailbox: "macc_work" },
      { tab: "needs_reply", folder: "sent" },
      { tab: "needs_reply" },
    ]);
  });

  test("choosing a tab carries or clears it, a folder clears it", () => {
    const scoped: Record<string, unknown> = {
      tab: "needs_reply",
      mailbox: "macc_work",
    };
    expect([
      patch({ tab: "updates", mailbox: "macc_work" }, {}).mailbox,
      patch({ tab: "needs_reply" }, scoped).mailbox,
      patch({ folder: "sent" }, scoped).mailbox,
      patch({ thread: "mthr_maya" }, scoped).mailbox,
    ]).toEqual(["macc_work", undefined, undefined, "macc_work"]);
  });
});

describe("mailView", () => {
  test("the drafts folder wins over the tab", () => {
    expect(mailView(parse({ tab: "updates", folder: "drafts" }))).toEqual({
      folder: "drafts",
    });
  });

  test("falls back to the tab", () => {
    expect(mailView(parse({ tab: "updates" }))).toEqual({ tab: "updates" });
  });
});

describe("patchSearch", () => {
  const prev: Record<string, unknown> = {
    tab: "needs_reply",
    thread: "mthr_maya",
  };

  test("choosing a tab closes the open thread", () => {
    expect(patch({ tab: "updates" }, prev)).toEqual({
      tab: "updates",
      folder: undefined,
      thread: undefined,
    });
  });

  test("opening a thread keeps the view", () => {
    expect(patch({ thread: "mthr_priya" }, prev)).toEqual({
      tab: "needs_reply",
      thread: "mthr_priya",
    });
  });

  test("opening the drafts folder closes the thread", () => {
    expect(patch({ folder: "drafts" }, prev)).toEqual({
      tab: "needs_reply",
      folder: "drafts",
      thread: undefined,
    });
  });

  test("choosing a tab leaves the drafts folder", () => {
    const drafts: Record<string, unknown> = {
      tab: "needs_reply",
      folder: "drafts",
    };
    expect(patch({ tab: "updates" }, drafts)).toEqual({
      tab: "updates",
      folder: undefined,
      thread: undefined,
    });
  });

  test("composing closes the open thread and keeps the view", () => {
    expect(patch({ compose: "new" }, prev)).toEqual({
      tab: "needs_reply",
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
      patch({ thread: "mthr_priya" }, composing),
      patch({ folder: "drafts" }, composing),
    ]).toEqual([
      { tab: "needs_reply", thread: "mthr_priya", compose: undefined },
      {
        tab: "needs_reply",
        folder: "drafts",
        thread: undefined,
        compose: undefined,
      },
    ]);
  });
});
