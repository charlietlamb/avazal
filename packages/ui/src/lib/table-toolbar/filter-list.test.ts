import { describe, expect, test } from "bun:test";
import type { Filter } from "@avazal/ui/lib/table-toolbar/filter";
import {
  addFilter,
  removeFilter,
  replaceFilter,
} from "@avazal/ui/lib/table-toolbar/filter-list";

const empty = (fieldId: string): Filter => ({ fieldId, op: { _tag: "Empty" } });

describe("filter list", () => {
  test("one filter per field, replaced not stacked", () => {
    const filters = [
      { fieldId: "Done", op: { _tag: "Is", values: ["false"] } },
      { fieldId: "Done", op: { _tag: "Is", values: ["true"] } },
      empty("Due"),
    ].reduce<readonly Filter[]>(
      (current, filter) => addFilter(current, filter as Filter),
      []
    );
    expect(filters).toEqual([
      { fieldId: "Done", op: { _tag: "Is", values: ["true"] } },
      empty("Due"),
    ]);
    expect(removeFilter(filters, "Done")).toEqual([empty("Due")]);
  });

  test("changing a chip's field replaces it in place and drops a duplicate", () => {
    const next = { fieldId: "Due", op: { _tag: "NotEmpty" } } as const;
    expect(replaceFilter([empty("Pri"), empty("Due")], "Pri", next)).toEqual([
      next,
    ]);
  });
});
