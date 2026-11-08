import { expect, test } from "bun:test";
import { dataTableView } from "./data-table-view";
import { slackBlocks } from "./slack/slack-blocks";

test("sorts raw numbers numerically, filters every cell and clamps a stale page", () => {
  const [block] = slackBlocks([
    {
      type: "data_table",
      caption: "Accounts",
      page_size: 1,
      rows: [
        [
          { type: "raw_text", text: "Name" },
          { type: "raw_text", text: "Revenue" },
        ],
        [
          { type: "raw_text", text: "Harbor" },
          { type: "raw_number", value: 20, text: "$20" },
        ],
        [
          { type: "raw_text", text: "Northwind" },
          { type: "raw_number", value: 100, text: "$100" },
        ],
      ],
    },
  ]);
  if (block?.kind !== "data_table") {
    throw new Error("Expected data table");
  }
  const view = { column: 1, descending: true, page: 0, query: "" };
  expect(dataTableView(block.table, view).rows[0]?.cells[0]?.sort).toBe(
    "Northwind"
  );
  expect(
    dataTableView(block.table, { ...view, query: "HARBOR", page: 8 })
  ).toMatchObject({ page: 0, total: 1, pages: 1 });
  expect(
    dataTableView(block.table, { ...view, query: "absent" })
  ).toMatchObject({ rows: [], total: 0, pages: 1 });
  expect(
    dataTableView(block.table, { ...view, page: 1 }).rows[0]?.cells[0]?.sort
  ).toBe("Harbor");
});
