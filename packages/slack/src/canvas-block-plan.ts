import { type CanvasHtmlBlock, canvasHtmlBlocks } from "./canvas-html-blocks";
import {
  type CanvasMarkdownBlock,
  canvasMarkdownBlocks,
} from "./canvas-markdown-blocks";
import {
  contested,
  type MergeHunk as Hunk,
  mergedMarkdown,
  mergeHunks,
} from "./canvas-merge";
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
      readonly alternative: string;
      readonly expected: string;
      readonly overwritten: boolean;
      readonly steps: readonly CanvasBlockStep[];
    }
  | { readonly _tag: "Unmapped" };

interface Remote extends CanvasMarkdownBlock {
  readonly id: string | undefined;
}

const UNMAPPED: CanvasBlockPlan = { _tag: "Unmapped" };

class Unmapped extends Error {}

const aligned = (
  markdown: readonly CanvasMarkdownBlock[],
  html: readonly CanvasHtmlBlock[]
): Remote[] | undefined =>
  markdown.length === html.length &&
  markdown.every((block, index) => block.kind === html[index]?.kind)
    ? markdown.map((block, index) => ({ ...block, id: html[index]?.id }))
    : undefined;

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
  if (!(base && local && remote) || base.length * local.length > 4_000_000) {
    return UNMAPPED;
  }
  const remoteText = remote.map(({ text }) => text);
  const hunks = mergeHunks(
    base.map(({ text }) => text),
    local,
    remoteText
  );
  const kept = hunks.filter((hunk) => !contested(hunk, remoteText));
  try {
    return {
      _tag: "Steps",
      steps: hunks.flatMap((hunk) => hunkSteps(hunk, remote)),
      expected: mergedMarkdown(input.remote, hunks, remote),
      alternative: mergedMarkdown(input.remote, kept, remote),
      overwritten: kept.length < hunks.length,
    };
  } catch (error) {
    if (error instanceof Unmapped) {
      return UNMAPPED;
    }
    throw error;
  }
};
