import { describe, expect, test } from "bun:test";
import type { FilterField } from "@avazal/ui/lib/table-toolbar/filter-field";
import {
  boundChoices,
  toggleValue,
  withOperator,
} from "@avazal/ui/lib/table-toolbar/filter-ops";

const field = (ops: FilterField["ops"]): FilterField => ({
  icon: null,
  id: "F",
  label: "Field",
  ops,
  valueLabel: (id) => id,
  values: () => [],
});

describe("filter ops", () => {
  test("switching operator keeps values and dates where they still apply", () => {
    const is = { _tag: "Is", values: ["high"] } as const;
    expect(withOperator(is, "IsNot", "2026-11-22")).toEqual({
      _tag: "IsNot",
      values: ["high"],
    });
    expect(withOperator(is, "Before", "2026-11-22")).toEqual({
      _tag: "Before",
      date: "2026-11-22",
    });
    expect(withOperator(is, "Contains", "2026-11-22")).toEqual({
      _tag: "Contains",
      text: "",
    });
  });

  test("values toggle in and out, keeping is not", () => {
    const op = toggleValue({ _tag: "IsNot", values: ["a"] }, "b");
    expect(op).toEqual({ _tag: "IsNot", values: ["a", "b"] });
    expect(toggleValue(op, "a")).toEqual({ _tag: "IsNot", values: ["b"] });
    expect(toggleValue({ _tag: "Empty" }, "a")).toEqual({
      _tag: "Is",
      values: ["a"],
    });
  });

  test("bound choices follow the field's operators", () => {
    expect(boundChoices(field(["Is", "IsNot"]), "2026-11-01")).toEqual([]);
    expect(
      boundChoices(
        field(["Before", "After", "Empty", "NotEmpty"]),
        "2026-11-01"
      ).map((choice) => choice.label)
    ).toEqual([
      "is before today",
      "is after today",
      "is empty",
      "is not empty",
    ]);
    expect(boundChoices(field(["Before"]), "2026-11-01")[0]?.op).toEqual({
      _tag: "Before",
      date: "2026-11-01",
    });
  });
});
