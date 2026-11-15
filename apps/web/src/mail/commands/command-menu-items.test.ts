import { describe, expect, test } from "bun:test";
import { NO_EDITS } from "@/components/dev/mail/fixtures/mail-fixture-edits";
import { fixtureInbox } from "@/components/dev/mail/fixtures/mail-fixtures";
import {
  type ActionItem,
  menuActions,
  menuThreads,
} from "@/mail/commands/command-menu-items";
import type { MailView } from "@/mail/state/mail-view";

const rows = (items: readonly ActionItem[]) =>
  items.map((item) => [item.label, item.hint]);

const viewThreads = (view: MailView) => {
  const inbox = fixtureInbox("default", view, NO_EDITS);
  return { view, page: inbox.status === "ready" ? inbox.page : undefined };
};

describe("menuActions", () => {
  test("lists mail actions and views with key hints when there is no thread to act on", () => {
    expect(rows(menuActions({ thread: null, mod: "⌘" }))).toEqual([
      ["Compose", "C"],
      ["Go to inbox", "G I"],
      ["Skim updates", "G U"],
      ["View other", "G O"],
      ["Go to drafts", "G D"],
      ["Go to scheduled", "G S"],
    ]);
  });

  test("leads with Mark done, the read toggle and Forward when a thread is open or focused", () => {
    const items = menuActions({
      thread: { unread: true },
      mod: "Ctrl",
    });
    expect(rows(items).slice(0, 5)).toEqual([
      ["Mark done", "E"],
      ["Mark as read", "⇧ I"],
      ["Forward", "F"],
      ["Compose", "C"],
      ["Go to inbox", "G I"],
    ]);
    expect(items.map((item) => item.id).slice(0, 3)).toEqual([
      "thread.done",
      "thread.read",
      "thread.forward",
    ]);
  });

  test("offers Mark as unread for a read thread", () => {
    const items = menuActions({
      thread: { unread: false },
      mod: "⌘",
    });
    expect(rows(items)[1]).toEqual(["Mark as unread", "⇧U"]);
  });
});

describe("menuThreads", () => {
  test("lists each thread once with the view it was found in", () => {
    const items = menuThreads([
      viewThreads({ tab: "updates" }),
      viewThreads({ folder: "drafts" }),
      viewThreads({ tab: "updates" }),
    ]);
    expect(items.map((item) => [item.subject, item.meta])).toEqual([
      ["Payout of $18,420.00 is on the way", "Stripe · Updates"],
      ["Weekly digest for Avazal", "Linear · Updates"],
      ["Deployment ready for avazal", "Vercel · Updates"],
      ["How the best teams run pricing", "Lenny's Newsletter · Updates"],
      ["Partner meeting next week?", "Maya Chen · Drafts"],
      ["Pilot contract redlines", "Daniel Ortiz · Drafts"],
      ["Intro: Avazal and Lumen Health", "Priya Raman · Drafts"],
      ["Harbor PM call notes", "Sarah Kim · Drafts"],
    ]);
  });
});
