import { describe, expect, test } from "bun:test";
import type { Inline } from "@avazal/schema/chat/messages/rich-text";
import { sectionParts } from "@/components/chat/rich/blocks/section-parts";

const t = (text: string, code = false): Inline =>
  code ? { _tag: "Text", text, style: { code: true } } : { _tag: "Text", text };

const tableOf = (inlines: readonly Inline[]) => {
  const part = sectionParts(inlines).find((each) => each.kind === "table");
  if (part?.kind !== "table") {
    throw new Error("no table");
  }
  return part.table;
};

const cellText = (inlines: readonly Inline[]) =>
  tableOf(inlines).rows.map((row) =>
    row.map((cell) =>
      cell.text.blocks
        .flatMap((block) => (block._tag === "Section" ? block.inlines : []))
        .map((inline) => (inline._tag === "Text" ? inline.text : ""))
        .join("")
    )
  );

describe("sectionParts", () => {
  test("keeps plain text untouched", () => {
    const inlines = [t("a | b\nnot a table")];
    expect(sectionParts(inlines)).toEqual([{ kind: "text", inlines }]);
  });

  test("splits prose around a pipe table", () => {
    const parts = sectionParts([
      t("Still different\n| Area | Files |\n|---|---|\n| "),
      t("billing_schedules", true),
      t(" | 1 |\n| Coupons | 2 |\n\n7 more files"),
    ]);
    expect(parts.map((part) => part.kind)).toEqual(["text", "table", "text"]);
    expect(parts[0]).toEqual({ kind: "text", inlines: [t("Still different")] });
    expect(parts[2]).toEqual({ kind: "text", inlines: [t("7 more files")] });
  });

  test("keeps inline styles inside cells", () => {
    const table = tableOf([
      t("| Area | Files |\n|---|---|\n| "),
      t("billing_schedules", true),
      t(" | 1 |"),
    ]);
    expect(table.rows[1]?.[0]?.text.blocks).toEqual([
      { _tag: "Section", inlines: [t("billing_schedules", true)] },
    ]);
    expect(table.rows[1]?.[1]?.sort).toBe(1);
  });

  test("pads short rows and ignores pipes in code", () => {
    expect(
      cellText([
        t("| A | B |\n| --- | --- |\n| "),
        t("x | y", true),
        t(" |\n| a \\| b | c |"),
      ])
    ).toEqual([
      ["A", "B"],
      ["x | y", ""],
      ["a | b", "c"],
    ]);
  });

  test("reads alignment from the delimiter, else infers numbers", () => {
    expect(
      tableOf([t("| A | B | C |\n|:-:|---|---|\n| x | 1 | y |\n| z | 2 | w |")])
        .align
    ).toEqual(["center", "right", "left"]);
  });

  test("needs a delimiter row that matches the header", () => {
    const inlines = [t("| A | B |\n|---|\n| x | y |")];
    expect(sectionParts(inlines)).toEqual([{ kind: "text", inlines }]);
  });
});
