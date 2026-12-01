import { describe, expect, test } from "bun:test";
import type { TriggerCondition } from "@avazal/schema/ambient/triggers/trigger";
import type { FilterField } from "@avazal/ui/lib/table-toolbar/filter-field";
import {
  missingOf,
  resolvedLabel,
  whenLabel,
} from "@/triggers/trigger-compose";
import { newValues } from "@/triggers/trigger-draft";
import type { RouteNames } from "@/triggers/trigger-routes";

const IN_SHIPPED: TriggerCondition = {
  fieldId: "where",
  op: { _tag: "Is", values: ["chcv_shipped"] },
};

const NOT_IN_SECRET: TriggerCondition = {
  fieldId: "where",
  op: { _tag: "IsNot", values: ["chcv_secret"] },
};

const FITS: TriggerCondition = { fieldId: "prompt", op: { _tag: "NotEmpty" } };

const byId = new Map([
  [
    "where",
    { valueLabel: (id: string) => id.replace("chcv_", "") } as FilterField,
  ],
]);

const names: RouteNames = {
  channel: (id) => id.replace("chcv_", ""),
  list: () => "Roadmap",
  owner: { pick: "Message me", pill: "DM you" },
};

const base = {
  ...newValues("personal"),
  conditions: [IN_SHIPPED],
  routes: [{ _tag: "Me" as const }],
};

describe("what the words resolved to", () => {
  test("every message in a channel skips sensitivity", () => {
    expect(resolvedLabel(base, { byId, names })).toBe(
      "New messages in #shipped · DM you"
    );
  });

  test("a judged rule shows its sensitivity", () => {
    expect(
      resolvedLabel(
        { ...base, conditions: [IN_SHIPPED, FITS] },
        { byId, names }
      )
    ).toBe("Matching messages in #shipped · DM you · Standard");
  });

  test("strictness set in the words shows without a condition", () => {
    expect(
      resolvedLabel({ ...base, sensitivity: "strict" }, { byId, names })
    ).toBe("New messages in #shipped · DM you · Strict");
  });

  test("an exclusion stays on the line", () => {
    expect(
      whenLabel({ ...base, conditions: [IN_SHIPPED, NOT_IN_SECRET] }, byId)
    ).toBe("New messages in #shipped not in #secret");
  });

  test("a list row adds the agent", () => {
    expect(resolvedLabel(base, { byId, names }, "Claude Code")).toBe(
      "New messages in #shipped · DM you · Claude Code"
    );
  });
});

describe("missing", () => {
  test("a message rule with nowhere to watch needs a when", () => {
    expect(missingOf({ ...base, conditions: [FITS] })).toEqual({
      routes: false,
      when: true,
    });
  });

  test("an exclusion alone does not say when", () => {
    expect(missingOf({ ...base, conditions: [NOT_IN_SECRET] }).when).toBe(true);
  });

  test("a schedule always says when, and no route needs a where", () => {
    expect(missingOf({ ...base, kind: "schedule", routes: [] })).toEqual({
      routes: true,
      when: false,
    });
  });
});
