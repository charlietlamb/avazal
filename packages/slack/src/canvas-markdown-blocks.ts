import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { gfm } from "micromark-extension-gfm";
import { splitFencedDivs } from "./canvas-fences";
import type { CanvasBlockKind } from "./canvas-html-blocks";

export interface CanvasMarkdownBlock {
  readonly end: number;
  readonly kind: CanvasBlockKind;
  readonly start: number;
  readonly text: string;
}

interface TopNode {
  readonly depth?: number;
  readonly position?: {
    readonly end: { readonly offset?: number };
    readonly start: { readonly offset?: number };
  };
  readonly type: string;
}

const KINDS: Record<string, CanvasBlockKind> = {
  paragraph: "p",
  list: "list",
  blockquote: "quote",
  code: "code",
  thematicBreak: "hr",
  table: "table",
};

const kindOf = (node: TopNode): CanvasBlockKind => {
  if (node.type === "heading") {
    return node.depth !== undefined && node.depth <= 3
      ? (`h${node.depth}` as CanvasBlockKind)
      : "other";
  }
  return KINDS[node.type] ?? "other";
};

export const canvasMarkdownBlocks = (
  markdown: string
): readonly CanvasMarkdownBlock[] | undefined => {
  if (splitFencedDivs(markdown).segments.some(({ kind }) => kind === "div")) {
    return;
  }
  const root = fromMarkdown(markdown, {
    extensions: [gfm()],
    mdastExtensions: [gfmFromMarkdown()],
  });
  const blocks: CanvasMarkdownBlock[] = [];
  for (const node of root.children as readonly TopNode[]) {
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;
    if (start === undefined || end === undefined) {
      return;
    }
    blocks.push({
      kind: kindOf(node),
      text: markdown.slice(start, end),
      start,
      end,
    });
  }
  return blocks;
};
