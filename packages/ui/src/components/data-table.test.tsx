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

const classesOf = (markup: string, tag: string) =>
  markup.match(new RegExp(`<${tag} class="([^"]*)"`))?.[1].split(" ") ?? [];

describe("DataTable variants", () => {
  test("list rows keep 16px gaps and the header pads like the rows", () => {
    const markup = table();
    expect(classesOf(markup, "tr")).toEqual(
      expect.arrayContaining(["gap-4", "px-3"])
    );
  });

  test("sheet cells own their padding, stretch to the row and sit under a ruled header", () => {
    const markup = table("sheet");
    const head = classesOf(markup, "tr");
    expect(head).toContain("border-b");
    expect(head).not.toContain("px-3");
    expect(classesOf(markup, "th")).toContain("px-3");
    expect(classesOf(markup, "td")).toContain("self-stretch");
  });

  test("grid rules every cell, renders section headers and a footer row", () => {
    const markup = renderToStaticMarkup(
      <DataTable
        columns={[{ id: "name", header: "Name", cell: (row: string) => row }]}
        footer="New item"
        frozen
        label="Rows"
        rowKey={(row) => row}
        sections={[{ key: "high", header: "High", rows: ["Alpha"] }]}
        variant="grid"
      />
    );
    expect(classesOf(markup, "th")).toEqual(
      expect.arrayContaining(["border-r", "sticky", "left-0"])
    );
    expect(markup.indexOf("High")).toBeLessThan(markup.indexOf("Alpha"));
    expect(markup.indexOf("Alpha")).toBeLessThan(markup.indexOf("New item"));
  });
});
