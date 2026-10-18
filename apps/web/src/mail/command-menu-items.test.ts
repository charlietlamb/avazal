import { describe, expect, test } from "bun:test";
import { DateTime } from "effect";
import {
  type ActionItem,
  menuActions,
  menuScore,
  menuThreads,
} from "@/mail/command-menu-items";
import { createFixtureClient } from "@/mail/fixture-client";
import { FIXTURE_NOW, fixtureState } from "@/mail/fixtures";
import { bindingsByGroup } from "@/mail/keymap";
import type { ViewId } from "@/mail/views";

const client = createFixtureClient(fixtureState(), () => FIXTURE_NOW);

const rows = (items: readonly ActionItem[]) =>
  items.map((item) => [item.label, item.hint]);

const effectOf = (items: readonly ActionItem[], label: string) => {
  const effect = items.find((item) => item.label === label)?.effect;
  if (effect?.kind === "remind") {
    return DateTime.formatIso(effect.at);
  }
  return effect?.id;
};

const viewThreads = async (view: ViewId) => ({
  view,
  threads: await client.listThreads(view),
});

describe("menuActions", () => {
  test("lists app actions with their key hints when there is no thread to act on", () => {
    expect(rows(menuActions({ hasThread: false, now: FIXTURE_NOW }))).toEqual([
      ["Compose", "C"],
      ["Keyboard shortcuts", "?"],
      ["Toggle theme", "T"],
      ["Settings", "⌘,"],
      ["View waiting", "G W"],
      ["Skim updates", "G U"],
    ]);
  });

  test("leads with reminders and Mark done when a thread is open or focused", () => {
    const items = menuActions({ hasThread: true, now: FIXTURE_NOW });
    expect(rows(items).slice(0, 5)).toEqual([
      ["Remind me tomorrow at 9:00", "H"],
      ["Remind me next week", null],
      ["Remind me if no reply in 3 days", null],
      ["Mark done", "E"],
      ["Compose", "C"],
    ]);
    expect(effectOf(items, "Remind me tomorrow at 9:00")).toBe("thread.remind");
    expect(effectOf(items, "Remind me next week")).toBe(
      "2025-10-20T09:00:00.000Z"
    );
    expect(effectOf(items, "Remind me if no reply in 3 days")).toBe(
      "2025-10-21T09:00:00.000Z"
    );
  });
});

describe("menuThreads", () => {
  test("lists each thread once with the view it lives in and its meta", async () => {
    const groups = await Promise.all(
      (["needs-reply", "waiting", "needs-reply"] as const).map(viewThreads)
    );
    const items = menuThreads(groups, client.self, FIXTURE_NOW);
    expect(items.map((item) => [item.subject, item.view, item.meta])).toEqual([
      ["Partner meeting next week?", "needs-reply", "Maya Chen"],
      ["Pilot contract redlines", "needs-reply", "Daniel Ortiz"],
      ["Intro: Avazal and Lumen Health", "needs-reply", "Priya Raman"],
      ["Harbor PM call notes", "needs-reply", "Sarah Kim"],
      [
        "Re: Usage-based pricing questions",
        "waiting",
        "Tom Becker · nudge Thu",
      ],
      ["Data room access", "waiting", "James Wu · nudge Mon"],
    ]);
  });
});

describe("searching the menu", () => {
  test("remind finds the reminder actions and no follow-up threads", async () => {
    const groups = await Promise.all(
      (["needs-reply", "waiting"] as const).map(viewThreads)
    );
    const matches = (text: string) => menuScore(text, "remind") === 1;
    const actions = menuActions({ hasThread: true, now: FIXTURE_NOW }).filter(
      (item) => matches(`${item.label} ${item.hint ?? ""}`)
    );
    const threads = menuThreads(groups, client.self, FIXTURE_NOW).filter(
      (item) => matches(`${item.subject} ${item.meta}`)
    );
    expect(rows(actions)).toEqual([
      ["Remind me tomorrow at 9:00", "H"],
      ["Remind me next week", null],
      ["Remind me if no reply in 3 days", null],
    ]);
    expect(threads).toEqual([]);
  });
});

describe("menuScore", () => {
  test("matches when every search word appears in any order", () => {
    expect(menuScore("Data room access James Wu", "james data")).toBe(1);
    expect(menuScore("Data room access James Wu", "remind")).toBe(0);
  });
});

describe("bindingsByGroup", () => {
  test("reads one group of the keymap in registry order", () => {
    expect(
      bindingsByGroup("Compose").map((binding) => [binding.label, binding.keys])
    ).toEqual([
      ["Close compose", "escape"],
      ["Compose", "c"],
      ["Send", "mod+enter"],
      ["Finish in my voice", "mod+j"],
    ]);
  });
});
