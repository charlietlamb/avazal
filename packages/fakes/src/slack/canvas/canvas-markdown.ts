import { slackInline } from "./canvas-inline";

const CODE_FENCE = /^ {0,3}(`{3,}|~{3,})/;
const DEEP_HEADING = /^ {0,3}#{4,6}(?:[ \t]|$)/;
const DATE_EMBED = /!\[\]\(slack_date:[^)]*\)/;
const QUOTED_LIST = /^>[ \t]*(?:[-*+]|\d+[.)])[ \t]/;
const DIV_OPEN = /^:{3,}[ \t]*\{\.([\w-]+)\}[ \t]*$/;
const FENCE_CLOSE = /^:{3,}[ \t]*$/;
const HEADING = /^ {0,3}(#{1,3})[ \t]+(.*)$/;
const THEMATIC = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const LIST_ITEM = /^([ \t]*)([-*+]|\d{1,9}([.)]))(?:[ \t]+(.*))?$/;
const QUOTE = /^ {0,3}>[ \t]?(.*)$/;
const TABLE_ROW = /^[ \t]*\|/;
const TABLE_DELIMITER =
  /^[ \t]*\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*$/;
const CELL_SPLIT = /(?<!\\)\|/;
const HARD_BREAK = /(?:\\| {2,})$/;
const SLACK_DELIMITER = "  ---  ";
const NESTED_INDENT = "    ";
const PARENTS: Readonly<Record<string, readonly (string | undefined)[]>> = {
  callout: [undefined],
  layout: [undefined],
  column: ["layout"],
};

const closesCode = (opener: string, line: string) => {
  const marker = CODE_FENCE.exec(line)?.[1];
  return marker?.[0] === opener[0] && marker.length >= opener.length;
};

const codeTracker = () => {
  let fence: string | null = null;
  return (line: string) => {
    const marker = CODE_FENCE.exec(line)?.[1];
    if (fence === null) {
      fence = marker ?? null;
      return fence !== null;
    }
    if (closesCode(fence, line)) {
      fence = null;
    }
    return true;
  };
};

const fenceError = (line: string, stack: string[]) => {
  const kind = DIV_OPEN.exec(line)?.[1];
  if (kind !== undefined) {
    if (!PARENTS[kind]?.includes(stack.at(-1))) {
      return true;
    }
    stack.push(kind);
    return false;
  }
  if (FENCE_CLOSE.test(line)) {
    stack.pop();
    return false;
  }
  const inside = stack.at(-1);
  return TABLE_ROW.test(line) && (inside === "callout" || inside === "column");
};

export const canvasEditError = (markdown: string): string | undefined => {
  const stack: string[] = [];
  const inCode = codeTracker();
  for (const line of markdown.split("\n")) {
    if (inCode(line)) {
      continue;
    }
    if (
      DEEP_HEADING.test(line) ||
      DATE_EMBED.test(line) ||
      QUOTED_LIST.test(line) ||
      fenceError(line, stack)
    ) {
      return "canvas_editing_failed";
    }
  }
  return;
};

const isBlank = (line: string | undefined) =>
  line === undefined || line.trim() === "";

const isTableStart = (lines: readonly string[], at: number) =>
  TABLE_ROW.test(lines[at] ?? "") && TABLE_DELIMITER.test(lines[at + 1] ?? "");

const isListItem = (line: string) =>
  LIST_ITEM.test(line) && !THEMATIC.test(line);

const interrupts = (lines: readonly string[], at: number) => {
  const line = lines[at] ?? "";
  return (
    CODE_FENCE.test(line) ||
    HEADING.test(line) ||
    DEEP_HEADING.test(line) ||
    THEMATIC.test(line) ||
    QUOTE.test(line) ||
    isListItem(line) ||
    isTableStart(lines, at)
  );
};

const joinLines = (lines: readonly string[]) =>
  lines.reduce((text, line, index) => {
    if (index === 0) {
      return line.trimStart();
    }
    const previous = lines[index - 1] ?? "";
    return HARD_BREAK.test(previous)
      ? `${text.replace(HARD_BREAK, "")}\n${line.trim()}`
      : `${text.trimEnd()} ${line.trim()}`;
  }, "");

interface Cursor {
  at: number;
  readonly domain: string;
  readonly lines: readonly string[];
}

const matchingClose = (lines: readonly string[], from: number) => {
  const inCode = codeTracker();
  let depth = 1;
  for (let at = from; at < lines.length; at++) {
    const line = lines[at] ?? "";
    if (inCode(line)) {
      continue;
    }
    if (DIV_OPEN.test(line)) {
      depth++;
    } else if (FENCE_CLOSE.test(line)) {
      depth--;
      if (depth === 0) {
        return at;
      }
    }
  }
  return -1;
};

const codeBlock = (cursor: Cursor) => {
  const first = cursor.lines[cursor.at] ?? "";
  const opener = CODE_FENCE.exec(first)?.[1] ?? "```";
  const out = [first];
  cursor.at++;
  while (cursor.at < cursor.lines.length) {
    const line = cursor.lines[cursor.at] ?? "";
    out.push(line);
    cursor.at++;
    if (closesCode(opener, line)) {
      break;
    }
  }
  return out.join("\n");
};

const cells = (row: string) => {
  const parts = row.trim().split(CELL_SPLIT);
  return parts
    .slice(
      parts[0]?.trim() === "" ? 1 : 0,
      parts.at(-1)?.trim() === "" ? -1 : parts.length
    )
    .map((cell) => cell.trim());
};

const tableBlock = (cursor: Cursor) => {
  const header = cells(cursor.lines[cursor.at] ?? "").map((cell) =>
    slackInline(cell, cursor.domain)
  );
  const rows = [
    `|${header.join("|")}|`,
    `|${header.map(() => SLACK_DELIMITER).join("|")}|`,
  ];
  cursor.at += 2;
  while (TABLE_ROW.test(cursor.lines[cursor.at] ?? "")) {
    rows.push(
      `|${cells(cursor.lines[cursor.at] ?? "")
        .map((cell) => slackInline(cell, cursor.domain))
        .join("|")}|`
    );
    cursor.at++;
  }
  return `${rows.join("\n")}\n`;
};

const quoteBlock = (cursor: Cursor) => {
  const lines: string[] = [];
  while (
    cursor.at < cursor.lines.length &&
    !isBlank(cursor.lines[cursor.at]) &&
    (lines.length === 0 ||
      QUOTE.test(cursor.lines[cursor.at] ?? "") ||
      !interrupts(cursor.lines, cursor.at))
  ) {
    const line = cursor.lines[cursor.at] ?? "";
    lines.push(QUOTE.exec(line)?.[1] ?? line);
    cursor.at++;
  }
  return slackInline(joinLines(lines), cursor.domain)
    .split("\n")
    .map((line) => `> ${line}`)
    .join("\n");
};

interface Item {
  readonly content: string[];
  readonly indent: number;
  readonly marker: string;
}

const listItems = (cursor: Cursor) => {
  const items: Item[] = [];
  while (cursor.at < cursor.lines.length && !isBlank(cursor.lines[cursor.at])) {
    const line = cursor.lines[cursor.at] ?? "";
    const item = isListItem(line) ? LIST_ITEM.exec(line) : null;
    if (item !== null) {
      items.push({
        indent: (item[1] ?? "").replaceAll("\t", NESTED_INDENT).length,
        marker: item[2] ?? "*",
        content: [item[4] ?? ""],
      });
    } else if (interrupts(cursor.lines, cursor.at)) {
      break;
    } else {
      items.at(-1)?.content.push(line);
    }
    cursor.at++;
  }
  return items;
};

const listBlock = (cursor: Cursor) => {
  const stack: { readonly column: number; readonly level: number }[] = [];
  const counters: number[] = [];
  return listItems(cursor)
    .map((item) => {
      while (stack.length > 0 && item.indent < (stack.at(-1)?.column ?? 0)) {
        stack.pop();
      }
      const parent = stack.at(-1);
      const level =
        parent === undefined
          ? Math.floor(item.indent / NESTED_INDENT.length)
          : parent.level + 1;
      stack.push({ column: item.indent + item.marker.length + 1, level });
      counters.length = level + 1;
      counters[level] = (counters[level] ?? 0) + 1;
      const delimiter = LIST_ITEM.exec(item.marker)?.[3];
      const marker =
        delimiter === undefined ? "*" : `${counters[level]}${delimiter}`;
      return `${NESTED_INDENT.repeat(level)}${marker} ${slackInline(
        joinLines(item.content),
        cursor.domain
      )}`;
    })
    .join("\n");
};

const paragraphBlock = (cursor: Cursor) => {
  const lines: string[] = [];
  while (
    cursor.at < cursor.lines.length &&
    !isBlank(cursor.lines[cursor.at]) &&
    (lines.length === 0 || !interrupts(cursor.lines, cursor.at))
  ) {
    lines.push(cursor.lines[cursor.at] ?? "");
    cursor.at++;
  }
  return slackInline(joinLines(lines), cursor.domain);
};

const divBlock = (cursor: Cursor, close: number) => {
  const open = cursor.lines[cursor.at] ?? "";
  const kind = DIV_OPEN.exec(open)?.[1];
  const body = blocks(
    cursor.lines.slice(cursor.at + 1, close),
    cursor.domain,
    kind === "layout" ? "\n" : "\n\n"
  );
  cursor.at = close + 1;
  return [open, ...(body === "" ? [] : [body]), cursor.lines[close]].join("\n");
};

const block = (cursor: Cursor) => {
  const line = cursor.lines[cursor.at] ?? "";
  if (CODE_FENCE.test(line)) {
    return codeBlock(cursor);
  }
  const close = DIV_OPEN.test(line)
    ? matchingClose(cursor.lines, cursor.at + 1)
    : -1;
  if (close !== -1) {
    return divBlock(cursor, close);
  }
  const heading = HEADING.exec(line);
  if (heading !== null) {
    cursor.at++;
    return `${heading[1]} ${slackInline((heading[2] ?? "").trim(), cursor.domain)}`;
  }
  if (THEMATIC.test(line)) {
    cursor.at++;
    return "---";
  }
  if (isTableStart(cursor.lines, cursor.at)) {
    return tableBlock(cursor);
  }
  if (QUOTE.test(line)) {
    return quoteBlock(cursor);
  }
  return isListItem(line) ? listBlock(cursor) : paragraphBlock(cursor);
};

const blocks = (
  lines: readonly string[],
  domain: string,
  separator: string
): string => {
  const cursor: Cursor = { at: 0, domain, lines };
  const out: string[] = [];
  while (cursor.at < lines.length) {
    if (isBlank(lines[cursor.at])) {
      cursor.at++;
      continue;
    }
    out.push(block(cursor));
  }
  return out.join(separator);
};

export const storedCanvasMarkdown = (
  markdown: string,
  domain: string
): string => blocks(markdown.split("\n"), domain, "\n\n");
