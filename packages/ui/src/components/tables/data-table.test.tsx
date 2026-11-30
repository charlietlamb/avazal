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

  test("each group owns a body so its sticky header leaves with its rows", () => {
    const markup = renderToStaticMarkup(
      <DataTable
        body={[
          { _tag: "Group", key: "high", header: "High", rows: ["Alpha"] },
          { _tag: "Group", key: "low", header: "Low", rows: ["Beta"] },
        ]}
        columns={[{ id: "name", header: "Name", cell: (row: string) => row }]}
        label="Rows"
        rowKey={(row) => row}
        variant="contained"
      />
    );
    const bodies = markup.split("<tbody").slice(1);
    expect(bodies).toHaveLength(2);
    expect(bodies[0]).toContain("High");
    expect(bodies[0]).toContain("Alpha");
    expect(bodies[1]).toContain("Low");
    expect(classesOf(markup, "tr", 1)).toEqual(
      expect.arrayContaining(["sticky", "top-8"])
    );
  });

  test("a group header fades on its body's scroll timeline and shadows only while stuck", () => {
    const markup = renderToStaticMarkup(
      <DataTable
        body={[{ _tag: "Group", key: "high", header: "High", rows: ["Alpha"] }]}
        columns={[{ id: "name", header: "Name", cell: (row: string) => row }]}
        label="Rows"
        rowKey={(row) => row}
        variant="rows"
      />
    );
    expect(classesOf(markup, "tbody")).toContain(
      "[view-timeline:--group_block]"
    );
    expect(classesOf(markup, "tr", 1)).toEqual(
      expect.arrayContaining(["group-handoff", "top-0", "[--group-top:0px]"])
    );
    expect(classesOf(markup, "td")).toContain("stuck:shadow-stuck");
  });
});
