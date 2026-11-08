import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { DataTable, type DataTableVariant } from "./data-table";

const table = (variant?: DataTableVariant) =>
  renderToStaticMarkup(
    <DataTable
      columns={[{ id: "name", header: "Name", cell: (row: string) => row }]}
      label="Rows"
      rowKey={(row) => row}
      rows={["Alpha"]}
      variant={variant}
    />
  );

const classesOf = (markup: string, tag: string, nth = 0) =>
  [...markup.matchAll(new RegExp(`<${tag} class="([^"]*)"`, "g"))][
    nth
  ]?.[1].split(" ") ?? [];

describe("DataTable variants", () => {
  test("list rows keep 16px gaps and the header pads like the rows", () => {
    const markup = table();
    expect(classesOf(markup, "tr")).toEqual(
      expect.arrayContaining(["gap-4", "px-3"])
    );
  });

  test("sheet rows are flat 32px lines under a ruled header", () => {
    const markup = table("sheet");
    const head = classesOf(markup, "tr");
    expect(head).toEqual(expect.arrayContaining(["border-b", "border-border"]));
    expect(head).not.toContain("px-3");
    expect(classesOf(markup, "td")).toContain("self-stretch");
    expect(classesOf(markup, "tr", 1)).toEqual(
      expect.arrayContaining(["h-8", "rounded-none", "border-border-subtle"])
    );
  });

  test("a body interleaves row blocks and full-width rows in order", () => {
    const markup = renderToStaticMarkup(
      <DataTable
        body={[
          { _tag: "Full", key: "high", content: "High" },
          { _tag: "Rows", key: "high-rows", rows: ["Alpha"] },
          { _tag: "Full", key: "new", content: "New item" },
        ]}
        columns={[
          { id: "name", header: "Name", cell: (row: string) => row, width: 96 },
        ]}
        label="Rows"
        rowKey={(row) => row}
        variant="sheet"
      />
    );
    expect(markup.indexOf("High")).toBeLessThan(markup.indexOf("Alpha"));
    expect(markup.indexOf("Alpha")).toBeLessThan(markup.indexOf("New item"));
    expect(markup).toContain("width:96px");
  });
});
