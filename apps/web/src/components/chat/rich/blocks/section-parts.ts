import {
  EMPTY_RICH_TEXT,
  type Inline,
  inlineText,
  type RichTextText,
  type TextStyle,
} from "@avazal/schema/chat/messages/rich-text";
import type {
  AppDataTable,
  DataCell,
  TableAlign,
} from "@/chat/app-content/app-content";
import { columnAlign } from "@/chat/app-content/data-table-view";

export type SectionPart =
  | { readonly kind: "text"; readonly inlines: readonly Inline[] }
  | {
      readonly kind: "table";
      readonly key: string;
      readonly table: AppDataTable;
    };

const PAGE_SIZE = 20;
const LINE_BREAK = /\n/;
const CELL_PIPE = /(?<!\\)\|/;
const ESCAPED_PIPE = /\\\|/g;
const ROW = /^\s*\|/;
const DELIMITER = /^\s*\|(?:\s*:?-+:?\s*\|)*\s*:?-+:?\s*\|?\s*$/;
const EDGE_PIPES = /^\||\|$/g;
const BLANK = /^\s*$/;
const NUMBER = /^-?[\d,]*\.?\d+$/;

const sameStyle = (a?: TextStyle, b?: TextStyle) =>
  a?.bold === b?.bold &&
  a?.italic === b?.italic &&
  a?.strike === b?.strike &&
  a?.underline === b?.underline &&
  a?.code === b?.code;

const appendText = (target: Inline[], text: string, style?: TextStyle) => {
  if (text === "") {
    return;
  }
  const last = target.at(-1);
  if (last?._tag === "Text" && sameStyle(last.style, style)) {
    target[target.length - 1] = { ...last, text: last.text + text };
    return;
  }
  target.push(
    style === undefined ? { _tag: "Text", text } : { _tag: "Text", text, style }
  );
};

const splitInlines = (
  inlines: readonly Inline[],
  separator: RegExp,
  splits: (inline: RichTextText) => boolean
): Inline[][] => {
  const parts: Inline[][] = [[]];
  for (const inline of inlines) {
    const current = parts.at(-1) ?? [];
    if (inline._tag !== "Text" || !splits(inline)) {
      current.push(inline);
      continue;
    }
    const [first = "", ...rest] = inline.text.split(separator);
    appendText(current, first, inline.style);
    for (const piece of rest) {
      const next: Inline[] = [];
      appendText(next, piece, inline.style);
      parts.push(next);
    }
  }
  return parts;
};

const textOf = (inlines: readonly Inline[]) =>
  inlines.map((inline) => inlineText(inline)).join("");

const trimCell = (inlines: readonly Inline[]): Inline[] => {
  const cell: Inline[] = [];
  inlines.forEach((inline, index) => {
    if (inline._tag !== "Text") {
      cell.push(inline);
      return;
    }
    const start = index === 0 ? inline.text.trimStart() : inline.text;
    const text = index === inlines.length - 1 ? start.trimEnd() : start;
    appendText(cell, text.replace(ESCAPED_PIPE, "|"), inline.style);
  });
  return cell;
};

const cellsOf = (row: readonly Inline[]) => {
  const [, ...cells] = splitInlines(
    row,
    CELL_PIPE,
    (inline) => inline.style?.code !== true
  );
  const last = cells.at(-1);
  return last !== undefined && BLANK.test(textOf(last))
    ? cells.slice(0, -1)
    : cells;
};

const dataCell = (inlines: readonly Inline[]): DataCell => {
  const cell = trimCell(inlines);
  const value = textOf(cell);
  return {
    control: null,
    sort: NUMBER.test(value) ? Number(value.replaceAll(",", "")) : value,
    text:
      cell.length === 0
        ? EMPTY_RICH_TEXT
        : { blocks: [{ _tag: "Section", inlines: cell }] },
  };
};

const delimiterAlign = (cell: string): TableAlign | null => {
  const value = cell.trim();
  if (value.startsWith(":") && value.endsWith(":")) {
    return "center";
  }
  if (value.endsWith(":")) {
    return "right";
  }
  return value.startsWith(":") ? "left" : null;
};

const delimiterCells = (line: string) =>
  line.trim().replace(EDGE_PIPES, "").split("|");

const tableEnd = (
  texts: readonly string[],
  at: number,
  lines: readonly Inline[][]
) => {
  const head = texts[at] ?? "";
  const delimiter = texts[at + 1] ?? "";
  if (
    !(ROW.test(head) && DELIMITER.test(delimiter)) ||
    cellsOf(lines[at] ?? []).length !== delimiterCells(delimiter).length
  ) {
    return at;
  }
  let end = at + 2;
  while (ROW.test(texts[end] ?? "")) {
    end += 1;
  }
  return end;
};

const tableOf = (
  head: readonly Inline[],
  delimiter: string,
  body: readonly Inline[][]
): AppDataTable => {
  const width = delimiterCells(delimiter).length;
  const rows = [head, ...body].map((row) => {
    const cells = cellsOf(row);
    return Array.from({ length: width }, (_, column) =>
      dataCell(cells[column] ?? [])
    );
  });
  const inferred = columnAlign(rows, width);
  return {
    align: delimiterCells(delimiter).map(
      (cell, column) => delimiterAlign(cell) ?? inferred[column] ?? "left"
    ),
    caption: null,
    pageSize: PAGE_SIZE,
    rowHeader: null,
    rows,
  };
};

const proseOf = (lines: readonly Inline[][]): SectionPart | null => {
  const first = lines.findIndex((line) => !BLANK.test(textOf(line)));
  const last = lines.findLastIndex((line) => !BLANK.test(textOf(line)));
  if (first === -1) {
    return null;
  }
  const inlines: Inline[] = [];
  lines.slice(first, last + 1).forEach((line, index) => {
    if (index > 0) {
      appendText(inlines, "\n");
    }
    for (const inline of line) {
      if (inline._tag === "Text") {
        appendText(inlines, inline.text, inline.style);
      } else {
        inlines.push(inline);
      }
    }
  });
  return { kind: "text", inlines };
};

export const sectionParts = (
  inlines: readonly Inline[]
): readonly SectionPart[] => {
  const lines = splitInlines(inlines, LINE_BREAK, () => true);
  const texts = lines.map(textOf);
  const parts: SectionPart[] = [];
  let tableOccurrences: Map<string, number> | undefined;
  let prose: Inline[][] = [];
  let at = 0;
  while (at < lines.length) {
    const end = tableEnd(texts, at, lines);
    if (end === at) {
      prose.push(lines[at] ?? []);
      at += 1;
      continue;
    }
    const text = proseOf(prose);
    if (text !== null) {
      parts.push(text);
    }
    prose = [];
    const source = JSON.stringify(lines.slice(at, end));
    tableOccurrences ??= new Map();
    const occurrence = tableOccurrences.get(source) ?? 0;
    tableOccurrences.set(source, occurrence + 1);
    parts.push({
      kind: "table",
      key: `table:${source}:${occurrence}`,
      table: tableOf(
        lines[at] ?? [],
        texts[at + 1] ?? "",
        lines.slice(at + 2, end)
      ),
    });
    at = end;
  }
  if (parts.length === 0) {
    return [{ kind: "text", inlines }];
  }
  const text = proseOf(prose);
  return text === null ? parts : [...parts, text];
};
