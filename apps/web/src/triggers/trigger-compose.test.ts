import { describe, expect, test } from "bun:test";
import type { TriggerCondition } from "@avazal/schema/ambient/triggers/trigger";
import type { FilterField } from "@avazal/ui/lib/table-toolbar/filter-field";
import {
  chipsLabel,
  pinnedValues,
  unpin,
  whenLabel,
  whenOf,
} from "@/triggers/trigger-compose";
import { AVAZAL, newValues } from "@/triggers/trigger-draft";
import type { RouteNames } from "@/triggers/trigger-routes";

const IN_SHIPPED: TriggerCondition = {
  fieldId: "where",
  op: { _tag: "Is", values: ["chcv_shipped"] },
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
  owner: { pick: "Message me", pill: "Messages you" },
};

const base = {
  ...newValues("personal"),
  conditions: [IN_SHIPPED],
  routes: [{ _tag: "Me" as const }],
};

describe("pinnedValues", () => {
  test("unpinned chips follow the words", () => {
    expect(pinnedValues(base, {})).toEqual(base);
  });

  test("a pinned chip wins over what the words say", () => {
    const routes = [{ _tag: "Thread" as const, mode: "draft" as const }];
    expect(pinnedValues(base, { routes }).routes).toEqual(routes);
  });

  test("pinning a schedule drops routes a schedule can't use", () => {
    const when = { ...whenOf(base), kind: "schedule" as const };
    const pinned = pinnedValues(
      { ...base, routes: [...base.routes, { _tag: "Thread", mode: "draft" }] },
      { when }
    );
    expect(pinned.kind).toBe("schedule");
    expect(pinned.routes).toEqual([{ _tag: "Me" }]);
  });

  test("unpinning lets the words decide again", () => {
    const pins = { agent: AVAZAL, routes: [] };
    expect(unpin(pins, "routes")).toEqual({ agent: AVAZAL });
  });
});

describe("chip labels", () => {
  test("every message in a channel skips sensitivity", () => {
    expect(whenLabel(whenOf(base), byId)).toBe("New messages in #shipped");
  });

  test("a judged rule shows its sensitivity", () => {
    expect(
      whenLabel(whenOf({ ...base, conditions: [IN_SHIPPED, FITS] }), byId)
    ).toBe("Matching messages in #shipped · Standard");
  });

  test("a list row reads when, where it sends and the agent", () => {
    expect(chipsLabel(base, { byId, names }, "Avazal")).toBe(
      "New messages in #shipped · Messages you · Avazal"
    );
  });
});
