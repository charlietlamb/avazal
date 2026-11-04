import {
  type CanvasMarkdownBlock,
  canvasMarkdownBlocks,
} from "./canvas-markdown-blocks";

export interface MergeHunk {
  readonly base: readonly string[];
  readonly local: readonly CanvasMarkdownBlock[];
  readonly remoteEnd: number;
  readonly remoteStart: number;
}

export interface CanvasMerge {
  readonly alternative: string;
  readonly markdown: string;
  readonly overwritten: boolean;
}

const MAX_CELLS = 4_000_000;

const matches = (left: readonly string[], right: readonly string[]) => {
  const table = Array.from({ length: left.length + 1 }, () =>
    new Array<number>(right.length + 1).fill(0)
  );
  for (let i = left.length - 1; i >= 0; i--) {
    for (let j = right.length - 1; j >= 0; j--) {
      table[i][j] =
        left[i] === right[j]
          ? table[i + 1][j + 1] + 1
          : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }
  const pairs: [number, number][] = [];
  let i = 0;
  let j = 0;
  while (i < left.length && j < right.length) {
    if (left[i] === right[j]) {
      pairs.push([i, j]);
      i++;
      j++;
    } else if (table[i + 1][j] >= table[i][j + 1]) {
      i++;
    } else {
      j++;
    }
  }
  return pairs;
};

const paired = (hunk: MergeHunk): MergeHunk[] => {
  const size = hunk.base.length;
  if (
    size < 2 ||
    hunk.local.length !== size ||
    hunk.remoteEnd - hunk.remoteStart !== size
  ) {
    return [hunk];
  }
  return hunk.base.map((text, index) => ({
    base: [text],
    local: hunk.local.slice(index, index + 1),
    remoteStart: hunk.remoteStart + index,
    remoteEnd: hunk.remoteStart + index + 1,
  }));
};

export const mergeHunks = (
  base: readonly string[],
  local: readonly CanvasMarkdownBlock[],
  remote: readonly string[]
): MergeHunk[] => {
  const toRemote = matches(base, remote);
  const pairs = [
    ...matches(
      base,
      local.map(({ text }) => text)
    ),
    [base.length, local.length] as [number, number],
  ];
  const hunks: MergeHunk[] = [];
  let previous: [number, number] = [-1, -1];
  for (const pair of pairs) {
    const [baseStart, localStart] = [previous[0] + 1, previous[1] + 1];
    if (pair[0] > baseStart || pair[1] > localStart) {
      const before = toRemote.filter(([b]) => b < baseStart);
      const after = toRemote.filter(([b]) => b >= pair[0]);
      hunks.push(
        ...paired({
          base: base.slice(baseStart, pair[0]),
          local: local.slice(localStart, pair[1]),
          remoteStart: (before.at(-1)?.[1] ?? -1) + 1,
          remoteEnd: after[0]?.[1] ?? remote.length,
        })
      );
    }
    previous = pair;
  }
  return hunks;
};

export const contested = (hunk: MergeHunk, remote: readonly string[]) => {
  const current = remote.slice(hunk.remoteStart, hunk.remoteEnd).join("\0");
  return (
    hunk.base.length > 0 &&
    current !== hunk.base.join("\0") &&
    current !== hunk.local.map(({ text }) => text).join("\0")
  );
};

const spliced = (
  source: string,
  hunk: MergeHunk,
  remote: readonly CanvasMarkdownBlock[]
): string => {
  const text = hunk.local.map((block) => block.text).join("\n\n");
  const first = hunk.base.length === 0 ? hunk.remoteEnd : hunk.remoteStart;
  const last = hunk.remoteEnd;
  const previous = remote[first - 1];
  const next = remote[last];
  if (first < last) {
    const from =
      text === "" && previous ? previous.end : (remote[first]?.start ?? 0);
    const to =
      text === "" && !previous && next
        ? next.start
        : (remote[last - 1]?.end ?? 0);
    return source.slice(0, from) + text + source.slice(to);
  }
  if (text === "") {
    return source;
  }
  if (previous) {
    return `${source.slice(0, previous.end)}\n\n${text}${source.slice(previous.end)}`;
  }
  return next
    ? `${source.slice(0, next.start)}${text}\n\n${source.slice(next.start)}`
    : text;
};

export const mergedMarkdown = (
  source: string,
  hunks: readonly MergeHunk[],
  remote: readonly CanvasMarkdownBlock[]
) =>
  [...hunks]
    .reverse()
    .reduce((result, hunk) => spliced(result, hunk, remote), source);

export const canvasMerge = (input: {
  readonly base: string;
  readonly local: string;
  readonly remote: string;
}): CanvasMerge | undefined => {
  const base = canvasMarkdownBlocks(input.base);
  const local = canvasMarkdownBlocks(input.local);
  const remote = canvasMarkdownBlocks(input.remote);
  if (!(base && local && remote) || base.length * local.length > MAX_CELLS) {
    return;
  }
  const remoteText = remote.map(({ text }) => text);
  const hunks = mergeHunks(
    base.map(({ text }) => text),
    local,
    remoteText
  );
  const kept = hunks.filter((hunk) => !contested(hunk, remoteText));
  return {
    markdown: mergedMarkdown(input.remote, hunks, remote),
    alternative: mergedMarkdown(input.remote, kept, remote),
    overwritten: kept.length < hunks.length,
  };
};
