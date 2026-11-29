import { describe, expect, test } from "bun:test";
import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import {
  isSuggested,
  lastRunLabel,
  tabCounts,
  triggerGroups,
} from "@/triggers/trigger-list";

const trigger = (
  id: string,
  scope: Trigger["scope"],
  name: string,
  ownerId = "u_1"
): Trigger => ({
  id: `trg_${id}` as TriggerId,
  name,
  scope,
  ownerId,
  when: {
    _tag: "Message",
    conditions: [{ fieldId: "type", op: { _tag: "Is", values: ["bug"] } }],
  },
  routes: [],
  agent: null,
  prompt: "Find it",
  enabled: true,
  paused: null,
  lastRunAt: null,
});

const TRIGGERS = [
  trigger("a", "team", "Bugs to Claude Code"),
  trigger("b", "personal", "Priya's asks", "u_2"),
  trigger("c", "team", "Feature specs", "u_2"),
];

const owner = (row: Trigger, fieldId: string) =>
  fieldId === "owner" ? [{ id: row.ownerId, label: row.ownerId }] : [];

describe("trigger list", () => {
  test("counts each tab", () => {
    expect([...tabCounts(TRIGGERS)]).toEqual([
      ["all", 3],
      ["team", 2],
      ["personal", 1],
    ]);
  });

  test("groups team before just you and keeps only the open tab", () => {
    const view = { filters: [], search: "", tab: "all" } as const;
    expect(
      triggerGroups(TRIGGERS, view, owner).map(({ rows, scope }) => [
        scope,
        rows.length,
      ])
    ).toEqual([
      ["team", 2],
      ["personal", 1],
    ]);
    expect(
      triggerGroups(TRIGGERS, { ...view, tab: "personal" }, owner).map(
        ({ scope }) => scope
      )
    ).toEqual(["personal"]);
  });

  test("an off rule that never ran reads as a suggestion", () => {
    const now = new Date("2026-11-29T09:00:00Z");
    const off = { ...TRIGGERS[0], enabled: false };
    expect(isSuggested(off)).toBe(true);
    expect(lastRunLabel(off, now)).toBe("Suggested");
    expect(isSuggested(TRIGGERS[0])).toBe(false);
    expect(lastRunLabel(TRIGGERS[0], now)).toBe("Never");
    const ran = { ...off, lastRunAt: new Date("2026-11-28T09:00:00Z") };
    expect(isSuggested(ran)).toBe(false);
    expect(lastRunLabel(ran, now)).not.toBe("Suggested");
  });

  test("searches names and applies filters", () => {
    const groups = triggerGroups(
      TRIGGERS,
      {
        filters: [{ fieldId: "owner", op: { _tag: "Is", values: ["u_2"] } }],
        search: "spec",
        tab: "all",
      },
      owner
    );
    expect(groups.flatMap(({ rows }) => rows.map(({ name }) => name))).toEqual([
      "Feature specs",
    ]);
  });
});
