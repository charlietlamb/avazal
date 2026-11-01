const CODE_FENCE = /^ {0,3}(?:`{3,}|~{3,})/;
const MENTION_EMBED = /!\[\]\(([@#][A-Z0-9]+)\)/g;
const DEEP_HEADING = /^#{4,6}[ \t]+/;
const STAR_BULLET = /^([ \t]*)\*[ \t]+(?![ \t]*\*[ \t]*\*[ \t*]*$)/;
const QUOTED_LIST = /^>[ \t]*(?:[-*+]|\d+[.)])[ \t]/;
const CALLOUT_OPEN = /^:{3,}[ \t]*\{[^{}\n]*\}[ \t]*$/;
const FENCE_CLOSE = /^:{3,}[ \t]*$/;
const TABLE_ROW = /^[ \t]*\|/;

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

export const canvasEditError = (markdown: string): string | undefined => {
  let depth = 0;
  for (const line of markdown.split("\n")) {
    if (QUOTED_LIST.test(line)) {
      return "canvas_editing_failed";
    }
    if (CALLOUT_OPEN.test(line)) {
      depth++;
      if (depth > 1) {
        return "canvas_editing_failed";
      }
    } else if (FENCE_CLOSE.test(line)) {
      depth = Math.max(0, depth - 1);
    } else if (depth > 0 && TABLE_ROW.test(line)) {
      return "canvas_editing_failed";
    }
  }
  return;
};

export const storedCanvasMarkdown = (markdown: string): string =>
  outsideCode(markdown, (line) =>
    line
      .replace(MENTION_EMBED, "<$1>")
      .replace(DEEP_HEADING, "")
      .replace(STAR_BULLET, "$1- ")
  ).trimEnd();
