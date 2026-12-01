import { describe, expect, test } from "bun:test";
import { makeFakeLists } from "./slack-fake-lists";

const errorOf = (response: { readonly json: unknown } | undefined) =>
  (response?.json as { readonly error?: string } | undefined)?.error;

const setup = () => {
  const { methods } = makeFakeLists([
    { id: "F0LIST", views: ["View0ALL"], rows: ["Rec0ONE"] },
  ]);
  const call = (method: string, params: Record<string, string>) =>
    errorOf(methods[method]?.(params));
  const create = (params: Record<string, string>) =>
    call("lists.columns.create", {
      list_id: "F0LIST",
      view_id: "View0ALL",
      name: "Notes",
      type: "text",
      ...params,
    });
  return { call, create };
};

describe("strict fake Slack list columns", () => {
  test("refuses the shapes Slack's client never sends", () => {
    const { create } = setup();
    expect(create({ view_id: "" })).toBe("invalid_arguments");
    expect(create({ options: "{format:text}" })).toBe("invalid_arguments");
    expect(create({ options: '{"dateFormat":"default"}' })).toBe(
      "invalid_arguments"
    );
    expect(create({ type: "todo_assignee" })).toBe("invalid_column_type");
    expect(create({ options: '{"date_format":"default"}' })).toBeUndefined();
  });

  test("refuses unknown keys, unknown columns and mismatched cells", () => {
    const { call, create } = setup();
    create({ type: "text" });
    expect(call("lists.columns.update", { list_id: "F0LIST" })).toBe(
      "column_not_found"
    );
    expect(
      call("lists.columns.delete", { list_id: "F0LIST", key: "col09" })
    ).toBe("column_not_found");
    const cell = (column_id: string) =>
      call("slackLists.items.update", {
        list_id: "F0LIST",
        cells: JSON.stringify([{ row_id: "Rec0ONE", column_id, user: ["U1"] }]),
      });
    expect(cell("Col09")).toBe("column_not_found");
    expect(cell("Col01")).toBe("invalid_input_type");
  });
});
