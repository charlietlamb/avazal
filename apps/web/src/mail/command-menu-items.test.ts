import { describe, expect, test } from "bun:test";
import { FIXTURE_LABELS } from "@/components/dev/label-fixtures";
import { NO_EDITS } from "@/components/dev/mail-fixture-edits";
import { fixtureInbox } from "@/components/dev/mail-fixtures";
import {
  type ActionItem,
  menuActions,
  menuScore,
  menuThreads,
} from "@/mail/command-menu-items";
import type { MailView } from "@/mail/mail-view";

const rows = (items: readonly ActionItem[]) =>
  items.map((item) => [item.label, item.hint]);

const viewThreads = (view: MailView) => {
  const inbox = fixtureInbox("default", view, NO_EDITS);
  return { view, page: inbox.status === "ready" ? inbox.page : undefined };
};

describe("menuActions", () => {
  test("lists app actions, views and labels with key hints when there is no thread to act on", () => {
    expect(
      rows(menuActions({ thread: null, labels: FIXTURE_LABELS, mod: "⌘" }))
    ).toEqual([
      ["Compose", "C"],
      ["Keyboard shortcuts", "?"],
      ["Toggle theme", "T"],
      ["Settings", "⌘,"],
      ["Go to inbox", "G I"],
      ["View waiting", "G W"],
      ["Skim updates", "G U"],
      ["View other", "G O"],
      ["Go to drafts", "G D"],
      ["Go to scheduled", "G S"],
      ["Go to Investors", null],
      ["Go to Customers", null],
      ["Go to Intros", null],
      ["Edit your profile", null],
      ["Set scheduling preferences", null],
      ["Workspace settings", null],
      ["Invite and manage members", null],
      ["View plan and usage", null],
      ["Manage connected accounts", null],
      ["Check sending health", null],
      ["Manage sender rules", null],
      ["Draft settings", null],
      ["Manage labels", null],
    ]);
  });

  test("leads with Mark done, the read toggle, Forward and moving the sender when a thread is open or focused", () => {
    const items = menuActions({
      thread: { unread: true },
      labels: [],
      mod: "Ctrl",
    });
    expect(rows(items).slice(0, 8)).toEqual([
      ["Mark done", "E"],
      ["Mark as read", "⇧ I"],
      ["Forward", "F"],
      ["Move sender to Needs reply", null],
      ["Move sender to Updates", null],
      ["Move sender to Other", null],
      ["Compose", "C"],
      ["Keyboard shortcuts", "?"],
    ]);
    expect(items.map((item) => item.effect).slice(0, 3)).toEqual([
      { kind: "command", id: "thread.done" },
      { kind: "command", id: "thread.read" },
      { kind: "command", id: "thread.forward" },
    ]);
  });

  test("offers Mark as unread for a read thread", () => {
    const items = menuActions({
      thread: { unread: false },
      labels: [],
      mod: "⌘",
    });
    expect(rows(items)[1]).toEqual(["Mark as unread", "⇧U"]);
  });
});

describe("menuThreads", () => {
  test("lists each thread once with the view it was found in", () => {
    const items = menuThreads([
      viewThreads({ tab: "waiting" }),
      viewThreads({ folder: "drafts" }),
      viewThreads({ tab: "waiting" }),
    ]);
    expect(items.map((item) => [item.subject, item.meta])).toEqual([
      ["Re: Usage-based pricing questions", "Tom Becker · Waiting"],
      ["Data room access", "James Wu · Waiting"],
      ["Partner meeting next week?", "Maya Chen · Drafts"],
      ["Pilot contract redlines", "Daniel Ortiz · Drafts"],
      ["Intro: Avazal and Lumen Health", "Priya Raman · Drafts"],
      ["Harbor PM call notes", "Sarah Kim · Drafts"],
    ]);
  });
});

describe("menuScore", () => {
  test("matches when every search word appears in any order", () => {
    expect([
      menuScore("Data room access James Wu", "james data"),
      menuScore("Data room access James Wu", "remind"),
    ]).toEqual([1, 0]);
  });
});
