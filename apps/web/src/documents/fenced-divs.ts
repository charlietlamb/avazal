const CODE_FENCE = /^ {0,3}(`{3,}|~{3,})/;
const DIV_OPEN = /^:{3,}[ \t]*(?:\{[^{}\n]*\}|[A-Za-z][\w-]*)[ \t]*$/;
const DIV_CLOSE = /^:{3,}[ \t]*$/;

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
      readonly padded: boolean;
      readonly body: string;
      readonly start: SourceStart;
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
    const body = lines.slice(at + 1, close);
    const padded = body.length > 1 && body[0] === "" && body.at(-1) === "";
    segments.push({
      kind: "div",
      open: line,
      close: lines[close] ?? "",
      padded,
      body: (padded ? body.slice(1, -1) : body).join("\n"),
      start: startAt(starts, at + (padded ? 2 : 1)),
    });
    at = close + 1;
  }
  flush();
  return { segments, stray };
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
