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

const sameText = (
  base: readonly string[],
  blocks: readonly CanvasMarkdownBlock[]
) =>
  base.length === blocks.length &&
  base.every((text, index) => text === blocks[index]?.text);

const pieces = (chunk: MergeHunk): MergeHunk[] => {
  const size = chunk.base.length;
  if (
    size < 2 ||
    chunk.local.length !== size ||
    chunk.remoteEnd - chunk.remoteStart !== size
  ) {
    return [chunk];
  }
  return chunk.base.map((text, index) => ({
    base: [text],
    local: chunk.local.slice(index, index + 1),
    remoteStart: chunk.remoteStart + index,
    remoteEnd: chunk.remoteStart + index + 1,
  }));
};

export const mergeHunks = (
  base: readonly string[],
  local: readonly CanvasMarkdownBlock[],
  remote: readonly string[]
): MergeHunk[] => {
  const toLocal = new Map(
    matches(
      base,
      local.map(({ text }) => text)
    )
  );
  const toRemote = new Map(matches(base, remote));
  const anchors: [number, number, number][] = [];
  for (const [index, localIndex] of toLocal) {
    const remoteIndex = toRemote.get(index);
    if (remoteIndex !== undefined) {
      anchors.push([index, localIndex, remoteIndex]);
    }
  }
  anchors.push([base.length, local.length, remote.length]);
  const hunks: MergeHunk[] = [];
  let previous: [number, number, number] = [-1, -1, -1];
  for (const anchor of anchors) {
    const chunk = {
      base: base.slice(previous[0] + 1, anchor[0]),
      local: local.slice(previous[1] + 1, anchor[1]),
      remoteStart: previous[2] + 1,
      remoteEnd: anchor[2],
    };
    hunks.push(
      ...pieces(chunk).filter((piece) => !sameText(piece.base, piece.local))
    );
    previous = anchor;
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
