const CODE_FENCE = /^ {0,3}(`{3,}|~{3,})/;
const DIV_OPEN = /^:{3,}[ \t]*(?:\{[^{}\n]*\}|[A-Za-z][\w-]*)[ \t]*$/;
const DIV_CLOSE = /^:{3,}[ \t]*$/;
const DIV_CLASS = /^:{3,}[ \t]*(?:\{\.([\w-]+)\}|([A-Za-z][\w-]*))/;

export interface SourceStart {
  readonly line: number;
  readonly offset: number;
}

export type FencedSegment =
  | {
      readonly kind: "markdown";
      readonly markdown: string;
      readonly start: SourceStart;
    }
  | {
      readonly kind: "div";
      readonly open: string;
      readonly close: string;
      readonly padStart: boolean;
      readonly padEnd: boolean;
      readonly tightBefore: boolean;
      readonly tightAfter: boolean;
      readonly body: string;
      readonly start: SourceStart;
      readonly outer: { readonly start: number; readonly end: number };
    };

const codeFenceTracker = () => {
  let fence: string | null = null;
  return (line: string) => {
    const marker = CODE_FENCE.exec(line)?.[1];
    if (fence === null) {
      fence = marker ?? null;
      return fence !== null;
    }
    if (
      marker !== undefined &&
      marker[0] === fence[0] &&
      marker.length >= fence.length
    ) {
      fence = null;
    }
    return true;
  };
};

const matchingClose = (lines: readonly string[], from: number) => {
  const inCode = codeFenceTracker();
  let depth = 1;
  for (let at = from; at < lines.length; at++) {
    const line = lines[at] ?? "";
    if (inCode(line)) {
      continue;
    }
    if (DIV_OPEN.test(line)) {
      depth++;
    } else if (DIV_CLOSE.test(line)) {
      depth--;
      if (depth === 0) {
        return at;
      }
    }
  }
  return -1;
};

const lineStarts = (lines: readonly string[]) => {
  const starts: number[] = [];
  let offset = 0;
  for (const line of lines) {
    starts.push(offset);
    offset += line.length + 1;
  }
  starts.push(offset);
  return starts;
};

const startAt = (starts: readonly number[], line: number): SourceStart => ({
  line,
  offset: starts[line] ?? 0,
});

const divSegment = (
  lines: readonly string[],
  starts: readonly number[],
  at: number,
  close: number
): FencedSegment => {
  const lead = lines.slice(at + 1, close);
  const padStart = lead[0] === "";
  const rest = padStart ? lead.slice(1) : lead;
  const padEnd = rest.length > 0 && rest.at(-1) === "";
  return {
    kind: "div",
    open: lines[at] ?? "",
    close: lines[close] ?? "",
    padStart,
    padEnd,
    tightBefore: at > 0 && lines[at - 1] !== "",
    tightAfter: close + 1 < lines.length && lines[close + 1] !== "",
    body: (padEnd ? rest.slice(0, -1) : rest).join("\n"),
    start: startAt(starts, at + (padStart ? 2 : 1)),
    outer: {
      start: starts[at] ?? 0,
      end: (starts[close] ?? 0) + (lines[close] ?? "").length,
    },
  };
};

export const splitFencedDivs = (
  markdown: string
): { readonly segments: FencedSegment[]; readonly stray: boolean } => {
  const lines = markdown.split("\n");
  const starts = lineStarts(lines);
  const segments: FencedSegment[] = [];
  const inCode = codeFenceTracker();
  let pending: string[] = [];
  let pendingFrom = 0;
  let stray = false;
  const flush = () => {
    if (pending.length > 0) {
      segments.push({
        kind: "markdown",
        markdown: pending.join("\n"),
        start: startAt(starts, pendingFrom),
      });
      pending = [];
    }
  };
  let at = 0;
  while (at < lines.length) {
    const line = lines[at] ?? "";
    const fence =
      !inCode(line) && (DIV_OPEN.test(line) || DIV_CLOSE.test(line));
    const close =
      fence && DIV_OPEN.test(line) ? matchingClose(lines, at + 1) : -1;
    if (close === -1) {
      stray ||= fence;
      if (pending.length === 0) {
        pendingFrom = at;
      }
      pending.push(line);
      at++;
      continue;
    }
    flush();
    segments.push(divSegment(lines, starts, at, close));
    at = close + 1;
  }
  flush();
  return { segments, stray };
};

const INLINE_CODE = /(`+)[^\n]*?\1/g;

export const outsideCode = (
  markdown: string,
  edit: (text: string) => string
): string => {
  const inCode = codeFenceTracker();
  return markdown
    .split("\n")
    .map((line) => {
      if (inCode(line)) {
        return line;
      }
      let result = "";
      let from = 0;
      for (const match of line.matchAll(INLINE_CODE)) {
        result += edit(line.slice(from, match.index)) + match[0];
        from = match.index + match[0].length;
      }
      return result + edit(line.slice(from));
    })
    .join("\n");
};

export const withoutCode = (markdown: string): string => {
  const inCode = codeFenceTracker();
  return markdown
    .split("\n")
    .map((line) => (inCode(line) ? "" : line.replace(INLINE_CODE, "")))
    .join("\n");
};

export const fencedDivClass = (open: string): string | undefined => {
  const match = DIV_CLASS.exec(open);
  return match?.[1] ?? match?.[2];
};

export const hasStrayFence = (markdown: string): boolean => {
  const { segments, stray } = splitFencedDivs(markdown);
  return (
    stray ||
    segments.some(
      (segment) => segment.kind === "div" && hasStrayFence(segment.body)
    )
  );
};
