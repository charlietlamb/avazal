import { type CanvasHtmlBlock, canvasHtmlBlocks } from "./canvas-html-blocks";
import {
  type CanvasMarkdownBlock,
  canvasMarkdownBlocks,
} from "./canvas-markdown-blocks";
import { slackEditMarkdown } from "./canvas-profile";

export type CanvasBlockStep =
  | {
      readonly _tag: "ReplaceBlock";
      readonly id: string;
      readonly markdown: string;
    }
  | {
      readonly _tag: "InsertAfter";
      readonly id: string;
      readonly markdown: string;
    }
  | {
      readonly _tag: "InsertBefore";
      readonly id: string;
      readonly markdown: string;
    }
  | { readonly _tag: "InsertAtStart"; readonly markdown: string }
  | { readonly _tag: "Append"; readonly markdown: string }
  | { readonly _tag: "DeleteBlock"; readonly id: string };

export type CanvasBlockPlan =
  | {
      readonly _tag: "Steps";
      readonly expected: string;
      readonly overwritten: boolean;
      readonly steps: readonly CanvasBlockStep[];
    }
  | { readonly _tag: "Unmapped" };

interface Remote extends CanvasMarkdownBlock {
  readonly id: string | undefined;
}

interface Hunk {
  readonly base: readonly string[];
  readonly local: readonly CanvasMarkdownBlock[];
  readonly remoteEnd: number;
  readonly remoteStart: number;
}

const MAX_CELLS = 4_000_000;
const UNMAPPED: CanvasBlockPlan = { _tag: "Unmapped" };

class Unmapped extends Error {}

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

const aligned = (
  markdown: readonly CanvasMarkdownBlock[],
  html: readonly CanvasHtmlBlock[]
): Remote[] | undefined =>
  markdown.length === html.length &&
  markdown.every((block, index) => block.kind === html[index]?.kind)
    ? markdown.map((block, index) => ({ ...block, id: html[index]?.id }))
    : undefined;

const hunksOf = (
  base: readonly string[],
  local: readonly CanvasMarkdownBlock[],
  remote: readonly string[]
): Hunk[] => {
  const toRemote = new Map(matches(base, remote));
  const pairs = [
    ...matches(
      base,
      local.map(({ text }) => text)
    ),
    [base.length, local.length] as [number, number],
  ];
  const hunks: Hunk[] = [];
  let previous: [number, number] = [-1, -1];
  for (const pair of pairs) {
    const [baseStart, localStart] = [previous[0] + 1, previous[1] + 1];
    if (pair[0] > baseStart || pair[1] > localStart) {
      const before = [...toRemote.entries()].filter(([b]) => b < baseStart);
      const after = [...toRemote.entries()].filter(([b]) => b >= pair[0]);
      hunks.push({
        base: base.slice(baseStart, pair[0]),
        local: local.slice(localStart, pair[1]),
        remoteStart: (before.at(-1)?.[1] ?? -1) + 1,
        remoteEnd: after[0]?.[1] ?? remote.length,
      });
    }
    previous = pair;
  }
  return hunks;
};

const required = (block: Remote | undefined) => {
  if (block?.id === undefined) {
    throw new Unmapped();
  }
  return block.id;
};

const insertSteps = (
  blocks: readonly CanvasMarkdownBlock[],
  remote: readonly Remote[],
  after: number,
  before: number
): CanvasBlockStep[] => {
  const markdown = blocks.map(({ text }) => slackEditMarkdown(text));
  const anchor = remote[after];
  if (anchor?.id !== undefined) {
    const id = anchor.id;
    return markdown
      .reverse()
      .map((text) => ({ _tag: "InsertAfter", id, markdown: text }));
  }
  const next = remote[before];
  if (next?.id !== undefined) {
    const id = next.id;
    return markdown.map((text) => ({
      _tag: "InsertBefore",
      id,
      markdown: text,
    }));
  }
  if (after < 0) {
    return markdown
      .reverse()
      .map((text) => ({ _tag: "InsertAtStart", markdown: text }));
  }
  if (before >= remote.length) {
    return markdown.map((text) => ({ _tag: "Append", markdown: text }));
  }
  throw new Unmapped();
};

const hunkSteps = (hunk: Hunk, remote: readonly Remote[]) => {
  const target =
    hunk.base.length === 0
      ? []
      : remote.slice(hunk.remoteStart, hunk.remoteEnd);
  const start = hunk.base.length === 0 ? hunk.remoteEnd : hunk.remoteStart;
  const shared = Math.min(target.length, hunk.local.length);
  const replaces: CanvasBlockStep[] = [];
  for (let index = 0; index < shared; index++) {
    const local = hunk.local[index];
    const block = target[index];
    if (local !== undefined && local.text !== block?.text) {
      if (local.kind !== block?.kind) {
        throw new Unmapped();
      }
      replaces.push({
        _tag: "ReplaceBlock",
        id: required(block),
        markdown: slackEditMarkdown(local.text),
      });
    }
  }
  const deletes: CanvasBlockStep[] = target
    .slice(shared)
    .map((block) => ({ _tag: "DeleteBlock", id: required(block) }));
  const extra = hunk.local.slice(shared);
  const inserts =
    extra.length === 0
      ? []
      : insertSteps(extra, remote, start + shared - 1, start + target.length);
  return [...inserts, ...replaces, ...deletes];
};

const spliced = (
  source: string,
  hunk: Hunk,
  remote: readonly Remote[]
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
  if (previous) {
    return `${source.slice(0, previous.end)}\n\n${text}${source.slice(previous.end)}`;
  }
  return next
    ? `${source.slice(0, next.start)}${text}\n\n${source.slice(next.start)}`
    : text;
};

const merged = (
  source: string,
  hunks: readonly Hunk[],
  remote: readonly Remote[]
) =>
  [...hunks]
    .reverse()
    .reduce((result, hunk) => spliced(result, hunk, remote), source);

export const canvasBlockPlan = (input: {
  readonly base: string;
  readonly html: string;
  readonly local: string;
  readonly remote: string;
}): CanvasBlockPlan => {
  const base = canvasMarkdownBlocks(input.base);
  const local = canvasMarkdownBlocks(input.local);
  const html = canvasHtmlBlocks(input.html);
  const parsed = canvasMarkdownBlocks(input.remote);
  const remote = parsed && html ? aligned(parsed, html) : undefined;
  if (!(base && local && remote) || base.length * local.length > MAX_CELLS) {
    return UNMAPPED;
  }
  const baseText = base.map(({ text }) => text);
  const remoteText = remote.map(({ text }) => text);
  const hunks = hunksOf(baseText, local, remoteText);
  const overwritten = hunks.some((hunk) => {
    const current = remoteText.slice(hunk.remoteStart, hunk.remoteEnd);
    return (
      hunk.base.length > 0 &&
      current.join("\0") !== hunk.base.join("\0") &&
      current.join("\0") !== hunk.local.map(({ text }) => text).join("\0")
    );
  });
  try {
    return {
      _tag: "Steps",
      steps: hunks.flatMap((hunk) => hunkSteps(hunk, remote)),
      expected: merged(input.remote, hunks, remote),
      overwritten,
    };
  } catch (error) {
    if (error instanceof Unmapped) {
      return UNMAPPED;
    }
    throw error;
  }
};
