const LIST_LINE = /^[*-] \S/;
const LEADING = /^ */;
const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const MIN_INDENT = 4;

const indentOf = (line: string) => LEADING.exec(line)?.[0].length ?? 0;

export const dedentedListLines = (
  lines: readonly string[]
): string[] | null => {
  if (lines.length === 0) {
    return null;
  }
  const depth = Math.min(...lines.map(indentOf));
  const dedented = lines.map((line) => line.slice(depth));
  return dedented.every((line) => LIST_LINE.test(line)) ? dedented : null;
};

export const dedentOrphanLists = (markdown: string) => {
  const lines = markdown.split("\n");
  const out: string[] = [];
  let fence: string | null = null;
  let at = 0;
  while (at < lines.length) {
    const line = lines[at] as string;
    const marker = FENCE.exec(line)?.[1]?.[0];
    if (marker !== undefined && (fence === null || fence === marker)) {
      fence = fence === null ? marker : null;
    }
    const opensBlock =
      fence === null &&
      indentOf(line) >= MIN_INDENT &&
      line.trim() !== "" &&
      (at === 0 || (lines[at - 1] as string).trim() === "");
    if (!opensBlock) {
      out.push(line);
      at++;
      continue;
    }
    let end = at;
    while (
      end < lines.length &&
      (lines[end] as string).trim() !== "" &&
      indentOf(lines[end] as string) >= MIN_INDENT
    ) {
      end++;
    }
    const block = lines.slice(at, end);
    out.push(...(dedentedListLines(block) ?? block));
    at = end;
  }
  return out.join("\n");
};
