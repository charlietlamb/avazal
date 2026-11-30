import { describe, expect, test } from "bun:test";
import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import {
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
  sensitivity: "standard",
  suggested: false,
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

  test("only a suggested rule reads Suggested", () => {
    const now = new Date("2026-11-29T09:00:00Z");
    const off = { ...TRIGGERS[0], enabled: false };
    expect(lastRunLabel({ ...off, suggested: true }, now)).toBe("Suggested");
    expect(lastRunLabel(off, now)).toBe("Never");
    expect(lastRunLabel(TRIGGERS[0], now)).toBe("Never");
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
