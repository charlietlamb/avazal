import { describe, expect, test } from "bun:test";
import type { ListColumn } from "@avazal/schema/chat-lists";
import {
  cellInput,
  editorFor,
  formatListDate,
  parseCellInput,
  parseListDate,
  sameCell,
  selectedOptions,
  yearOf,
} from "@/chat/list-cells";

const column = (overrides: Partial<ListColumn>): ListColumn => ({
  id: "Col1",
  name: "Status",
  kind: "select",
  primary: false,
  editable: true,
  options: [
    { id: "o1", label: "Done", color: "green" },
    { id: "o2", label: "Not started", color: null },
  ],
  ...overrides,
});

describe("editorFor", () => {
  test("editable text, date, number, checkbox and select columns", () => {
    expect(editorFor(column({ kind: "date" }))).toBe("date");
    expect(editorFor(column({ kind: "select" }))).toBe("select");
    expect(editorFor(column({ kind: "person" }))).toBeNull();
    expect(editorFor(column({ kind: "text", editable: false }))).toBeNull();
  });
});

describe("dates", () => {
  test("formats ISO dates as day and month", () => {
    expect(formatListDate("2026-11-07")).toBe("7 Nov");
    expect(formatListDate("2026-10-31")).toBe("31 Oct");
  });

  test("parses typed dates against a year", () => {
    expect(parseListDate("7 Nov", 2026)).toBe("2026-11-07");
    expect(parseListDate("Nov 7", 2026)).toBe("2026-11-07");
    expect(parseListDate("7 November 2027", 2026)).toBe("2027-11-07");
    expect(parseListDate("2026-02-03", 2020)).toBe("2026-02-03");
    expect(parseListDate("31 Feb", 2026)).toBeNull();
    expect(parseListDate("soon", 2026)).toBeNull();
  });

  test("the year comes from the current cell", () => {
    expect(yearOf({ _tag: "Date", date: "2025-03-01" }, 2026)).toBe(2025);
    expect(yearOf({ _tag: "Empty" }, 2026)).toBe(2026);
  });
});

describe("parseCellInput", () => {
  test("text, number and date edits", () => {
    expect(parseCellInput("text", "  Ship it ", 2026)).toEqual({
      _tag: "Text",
      text: "Ship it",
    });
    expect(parseCellInput("number", "1,250.5", 2026)).toEqual({
      _tag: "Number",
      value: 1250.5,
    });
    expect(parseCellInput("number", "twelve", 2026)).toBeNull();
    expect(parseCellInput("date", "7 Nov", 2026)).toEqual({
      _tag: "Date",
      date: "2026-11-07",
    });
    expect(parseCellInput("date", "", 2026)).toEqual({ _tag: "Empty" });
  });

  test("the input starts from the current value", () => {
    expect(cellInput({ _tag: "Date", date: "2026-10-28" })).toBe("28 Oct");
    expect(cellInput({ _tag: "Number", value: 4 })).toBe("4");
    expect(cellInput(undefined)).toBe("");
  });

  test("unchanged edits are detected", () => {
    expect(
      sameCell({ _tag: "Text", text: "a" }, { _tag: "Text", text: "a" })
    ).toBe(true);
    expect(sameCell(undefined, { _tag: "Empty" })).toBe(true);
    expect(sameCell({ _tag: "Text", text: "a" }, { _tag: "Empty" })).toBe(
      false
    );
  });
});

test("selectedOptions maps option ids to options", () => {
  expect(
    selectedOptions(column({}), { _tag: "Select", optionIds: ["o2"] }).map(
      (option) => option.label
    )
  ).toEqual(["Not started"]);
});
