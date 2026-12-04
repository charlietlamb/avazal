import { describe, expect, test } from "bun:test";
import type { Filter } from "@avazal/contracts/filters/filter";
import { VIEWER } from "@avazal/schema/tasks/tasks";
import {
  fromSlackFilter,
  textColumnsOf,
  toSlackFilter,
} from "../../src/mapping/lists/list-view-filters";
import { slackViewParams } from "../../src/mapping/lists/list-view-writes";

const text = textColumnsOf([
  { id: "ColT", type: "text" },
  { id: "ColP", type: "todo_assignee" },
]);

const roundTrip = (filter: Filter) =>
  fromSlackFilter(toSlackFilter(filter), text);

describe("Slack view filters", () => {
  test("every filter survives the trip to Slack and back", () => {
    const filters: Filter[] = [
      { fieldId: "ColP", op: { _tag: "Is", values: [VIEWER] } },
      { fieldId: "ColP", op: { _tag: "IsNot", values: ["U1", "U2"] } },
      { fieldId: "ColT", op: { _tag: "Contains", text: "parity" } },
      { fieldId: "ColP", op: { _tag: "Empty" } },
      { fieldId: "ColP", op: { _tag: "NotEmpty" } },
      { fieldId: "ColD", op: { _tag: "Before", date: "2026-11-20" } },
      { fieldId: "ColD", op: { _tag: "After", date: "2026-11-01" } },
    ];
    expect(filters.map(roundTrip)).toEqual(filters);
  });

  test("the viewer is Slack's viewer on the wire", () => {
    expect(
      toSlackFilter({ fieldId: "ColP", op: { _tag: "Is", values: [VIEWER] } })
    ).toEqual({ column_id: "ColP", operator: "contains", values: ["viewer"] });
  });

  test("drop filters Avazal can't show", () => {
    const drop = (operator: string, values: unknown[]) =>
      fromSlackFilter({ column_id: "ColD", operator, values }, text);
    expect(drop("less_than", ["next_week"])).toBeNull();
    expect(drop("contains", [])).toBeNull();
    expect(drop("between", ["1", "2"])).toBeNull();
  });
});

describe("Slack view writes", () => {
  test("encode filters, sorts, grouping and visibility as Slack reads them", () => {
    const params = slackViewParams(
      [
        { fieldId: "ColT", visible: true },
        { fieldId: "ColP", visible: true },
      ],
      {
        filters: [{ fieldId: "ColP", op: { _tag: "Is", values: [VIEWER] } }],
        sorts: [{ fieldId: "ColD", direction: "desc" }],
        groupBy: null,
        hidden: ["ColP"],
      }
    );
    expect(JSON.parse(params.filters ?? "")).toEqual([
      { column_id: "ColP", operator: "contains", values: ["viewer"] },
    ]);
    expect(JSON.parse(params.sorts ?? "")).toEqual([
      { column_id: "ColD", ascending: false },
    ]);
    expect(JSON.parse(params.grouping ?? "")).toEqual({
      group_by_column_id: "",
    });
    expect(JSON.parse(params.columns ?? "")).toEqual([
      { id: "ColT", visible: true },
      { id: "ColP", visible: false },
    ]);
  });

  test("leave columns alone when the view has none", () => {
    const params = slackViewParams([], {
      filters: [],
      sorts: [],
      groupBy: "ColS",
      hidden: [],
    });
    expect(params.columns).toBeUndefined();
    expect(JSON.parse(params.grouping ?? "")).toEqual({
      group_by_column_id: "ColS",
    });
  });
});
