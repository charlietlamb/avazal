const CODE_FENCE = /^ {0,3}(?:`{3,}|~{3,})/;
const MENTION_EMBED = /!\[\]\(([@#][A-Z0-9]+)\)/g;
const DEEP_HEADING = /^#{4,6}[ \t]+/;
const DASH_BULLET = /^([ \t]*)[-+][ \t]+(?![ \t]*[-+][ \t]*[-+][ \t-+]*$)/;
const QUOTED_LIST = /^>[ \t]*(?:[-*+]|\d+[.)])[ \t]/;
const DIV_OPEN = /^:{3,}[ \t]*\{\.([\w-]+)\}[ \t]*$/;
const FENCE_CLOSE = /^:{3,}[ \t]*$/;
const TABLE_ROW = /^[ \t]*\|/;
const TABLE_DELIMITER =
  /^[ \t]*\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*$/;
const CELL_SPLIT = /(?<!\\)\|/;
const SLACK_DELIMITER = "  ---  ";
const PARENTS: Readonly<Record<string, readonly (string | undefined)[]>> = {
  callout: [undefined],
  layout: [undefined],
  column: ["layout"],
};

const outsideCode = (markdown: string, edit: (line: string) => string) => {
  let inCode = false;
  return markdown
    .split("\n")
    .map((line) => {
      if (CODE_FENCE.test(line)) {
        inCode = !inCode;
        return line;
      }
      return inCode ? line : edit(line);
    })
    .join("\n");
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
  for (const line of markdown.split("\n")) {
    if (QUOTED_LIST.test(line) || fenceError(line, stack)) {
      return "canvas_editing_failed";
    }
  }
  return;
};

const cells = (row: string) => {
  const parts = row.trim().split(CELL_SPLIT);
  return parts.slice(
    parts[0]?.trim() === "" ? 1 : 0,
    parts.at(-1)?.trim() === "" ? -1 : parts.length
  );
};

const slackTables = (markdown: string) => {
  const lines = markdown.split("\n");
  const out: string[] = [];
  let at = 0;
  let inCode = false;
  while (at < lines.length) {
    const line = lines[at] ?? "";
    inCode = CODE_FENCE.test(line) ? !inCode : inCode;
    if (
      inCode ||
      !(TABLE_ROW.test(line) && TABLE_DELIMITER.test(lines[at + 1] ?? ""))
    ) {
      out.push(line);
      at++;
      continue;
    }
    const width = cells(line).length;
    out.push(
      `|${cells(line)
        .map((cell) => cell.trim())
        .join("|")}|`
    );
    out.push(
      `|${Array.from({ length: width }, () => SLACK_DELIMITER).join("|")}|`
    );
    at += 2;
    while (TABLE_ROW.test(lines[at] ?? "")) {
      out.push(
        `|${cells(lines[at] ?? "")
          .map((cell) => cell.trim())
          .join("|")}|`
      );
      at++;
    }
    if (lines[at] === "" && lines[at + 1] !== "" && at + 1 < lines.length) {
      out.push("");
    }
  }
  return out.join("\n");
};

export const storedCanvasMarkdown = (markdown: string): string =>
  slackTables(
    outsideCode(markdown, (line) =>
      line
        .replace(MENTION_EMBED, "<$1>")
        .replace(DEEP_HEADING, "")
        .replace(DASH_BULLET, "$1* ")
    )
  ).trimEnd();
