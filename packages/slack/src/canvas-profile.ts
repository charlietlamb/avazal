import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { gfm } from "micromark-extension-gfm";
import {
  type FencedSegment,
  fencedDivClass,
  splitFencedDivs,
  withoutCode,
} from "./canvas-fences";
import { slackFileImageId } from "./canvas-images";
import {
  compactMaskedTokens,
  isMentionToken,
  isSlackDateToken,
  maskedTokenIndexes,
  maskSlackTokens,
  restoreSlackTokens,
  slackEditToken,
  slackTokenIdentity,
} from "./canvas-tokens";

const MAX_CANVAS_CONTENT = 1_048_576;
const MAX_TABLE_CELLS = 300;
const MAX_HEADING_DEPTH = 3;
const MAX_COLUMNS = 3;
const RAW_SYNTAX = /<|^(?![ \t]*>).*>/m;
const RELATIVE_LINK = /\]\((?![a-z][a-z0-9+.-]*:)/i;

interface Node {
  readonly children?: readonly Node[];
  readonly depth?: number;
  readonly type: string;
  readonly url?: string;
  readonly value?: string;
}

type Container = "root" | "callout" | "layout" | "column";

type Block =
  | { readonly kind: "markdown"; readonly root: Node }
  | {
      readonly kind: "div";
      readonly open: string;
      readonly blocks: readonly Block[];
    };

interface Analysis {
  readonly blocks: readonly Block[];
  readonly textTokens: ReadonlySet<number>;
  readonly tokens: readonly string[];
}

const parse = (markdown: string) =>
  fromMarkdown(markdown, {
    extensions: [gfm()],
    mdastExtensions: [gfmFromMarkdown()],
  });

const blocksOf = (masked: string): Block[] | undefined => {
  const { segments, stray } = splitFencedDivs(masked);
  if (stray) {
    return;
  }
  const blocks: Block[] = [];
  for (const segment of segments) {
    const block = blockOf(segment);
    if (block === undefined) {
      return;
    }
    blocks.push(block);
  }
  return blocks;
};

const blockOf = (segment: FencedSegment): Block | undefined => {
  if (segment.kind === "markdown") {
    return { kind: "markdown", root: parse(segment.markdown) };
  }
  const blocks = blocksOf(segment.body);
  return blocks === undefined
    ? undefined
    : { kind: "div", open: segment.open.replaceAll(/[ \t]+/g, ""), blocks };
};

const nodesOf = function* (node: Node): Generator<Node> {
  yield node;
  for (const child of node.children ?? []) {
    yield* nodesOf(child);
  }
};

const rootsOf = function* (blocks: readonly Block[]): Generator<Node> {
  for (const block of blocks) {
    if (block.kind === "markdown") {
      yield block.root;
    } else {
      yield* rootsOf(block.blocks);
    }
  }
};

const analyze = (markdown: string): Analysis | undefined => {
  const { masked, tokens } = maskSlackTokens(markdown);
  const blocks = blocksOf(masked);
  if (blocks === undefined) {
    return;
  }
  const textTokens = new Set<number>();
  for (const root of rootsOf(blocks)) {
    for (const node of nodesOf(root)) {
      if (node.type === "text") {
        for (const index of maskedTokenIndexes(node.value ?? "")) {
          textTokens.add(index);
        }
      }
    }
  }
  return { blocks, tokens, textTokens };
};

const has = (node: Node, types: readonly string[]) =>
  [...nodesOf(node)].some(
    (inner) => inner !== node && types.includes(inner.type)
  );

const nodeIssue = (node: Node): string | undefined => {
  switch (node.type) {
    case "heading":
      return (node.depth ?? 0) > MAX_HEADING_DEPTH
        ? "Slack stores headings below level 3 as plain paragraphs"
        : undefined;
    case "html":
      return "Slack drops raw HTML from canvases";
    case "image":
      return slackFileImageId(node.url ?? "") === undefined
        ? "Only images stored in Slack can be saved to a canvas"
        : undefined;
    case "imageReference":
      return "Images and embeds round-trip only when edited in Slack";
    case "definition":
    case "linkReference":
    case "footnoteDefinition":
    case "footnoteReference":
      return "Slack does not keep reference links or footnotes";
    case "blockquote":
      return has(node, ["list", "code", "table"])
        ? "Slack refuses lists, code and tables inside quotes"
        : undefined;
    case "listItem":
      return has(node, ["code", "table"])
        ? "Slack refuses code blocks and tables inside lists"
        : undefined;
    case "table":
      return (node.children ?? []).reduce(
        (cells, row) => cells + (row.children?.length ?? 0),
        0
      ) > MAX_TABLE_CELLS
        ? "Slack refuses tables with more than 300 cells"
        : undefined;
    default:
      return;
  }
};

const CONTAINED: Readonly<Record<Container, string>> = {
  root: "",
  callout: "Slack refuses tables and code blocks inside callouts",
  column: "Slack refuses tables and code blocks inside columns",
  layout: "Column layouts can only hold columns",
};

const INNER: Readonly<Record<string, Container>> = {
  callout: "callout",
  column: "column",
  layout: "layout",
};

const markdownIssue = (root: Node, container: Container) => {
  for (const node of nodesOf(root)) {
    const contained =
      container !== "root" &&
      (container === "layout"
        ? node.type !== "root"
        : node.type === "table" || node.type === "code");
    const issue =
      nodeIssue(node) ?? (contained ? CONTAINED[container] : undefined);
    if (issue !== undefined) {
      return issue;
    }
  }
  return;
};

const divIssue = (kind: string | undefined, container: Container) => {
  if (kind === "callout") {
    return container === "root"
      ? undefined
      : "Slack refuses callouts inside callouts and columns";
  }
  if (kind === "layout") {
    return container === "root"
      ? undefined
      : "Slack refuses column layouts inside other blocks";
  }
  if (kind === "column") {
    return container === "layout"
      ? undefined
      : "Slack keeps columns only inside a column layout";
  }
  return "Only callouts and column layouts can be written to Slack";
};

const blocksIssue = (
  blocks: readonly Block[],
  container: Container
): string | undefined => {
  if (
    container === "layout" &&
    blocks.filter((block) => block.kind === "div").length > MAX_COLUMNS
  ) {
    return "Slack allows at most three columns";
  }
  for (const block of blocks) {
    const issue = blockIssue(block, container);
    if (issue !== undefined) {
      return issue;
    }
  }
  return;
};

const blockIssue = (block: Block, container: Container): string | undefined => {
  if (block.kind === "markdown") {
    return markdownIssue(block.root, container);
  }
  const kind = fencedDivClass(block.open);
  const kindIssue = divIssue(kind, container);
  return kindIssue === undefined
    ? blocksIssue(block.blocks, INNER[kind ?? ""] ?? "callout")
    : kindIssue;
};

const sourceIssue = (markdown: string): string | undefined => {
  if (markdown.length > MAX_CANVAS_CONTENT) {
    return "Slack canvases are limited to 1 MiB of Markdown";
  }
  if (markdown.includes("\r")) {
    return "Carriage returns are not preserved by Slack";
  }
  const masked = withoutCode(maskSlackTokens(markdown).masked);
  if (RAW_SYNTAX.test(masked)) {
    return "Raw HTML, autolinks and bare angle brackets do not round-trip through Slack";
  }
  if (RELATIVE_LINK.test(masked)) {
    return "Slack needs absolute link URLs";
  }
  return;
};

export const canvasReadIssue = (markdown: string): string | undefined => {
  const issue = sourceIssue(markdown);
  if (issue !== undefined) {
    return issue;
  }
  const analysis = analyze(markdown);
  if (analysis === undefined) {
    return "Unclosed callout fences do not round-trip through Slack";
  }
  return blocksIssue(analysis.blocks, "root");
};

export interface CanvasWriteOptions {
  readonly richWrites: boolean;
}

const writtenTokens = (markdown: string) => {
  const analysis = analyze(markdown);
  return analysis === undefined
    ? []
    : analysis.tokens.filter((_, index) => analysis.textTokens.has(index));
};

const divKinds = function* (blocks: readonly Block[]): Generator<string> {
  for (const block of blocks) {
    if (block.kind === "div") {
      yield fencedDivClass(block.open) ?? "";
      yield* divKinds(block.blocks);
    }
  }
};

const hasSlackImage = (blocks: readonly Block[]) =>
  [...rootsOf(blocks)].some((root) =>
    [...nodesOf(root)].some(
      (node) =>
        node.type === "image" && slackFileImageId(node.url ?? "") !== undefined
    )
  );

const richIssue = (markdown: string): string | undefined => {
  const tokens = writtenTokens(markdown);
  if (tokens.some((token) => !isSlackDateToken(token))) {
    return "Mentions, dates and @here can't be saved to Slack from Avazal yet";
  }
  if (tokens.length > 0) {
    return "Dates can't be saved to Slack from Avazal yet";
  }
  const blocks = analyze(markdown)?.blocks ?? [];
  const kinds = new Set(divKinds(blocks));
  if (kinds.has("callout")) {
    return "Callouts can't be saved to Slack from Avazal yet";
  }
  if (kinds.size > 0) {
    return "Columns can't be saved to Slack from Avazal yet";
  }
  return hasSlackImage(blocks)
    ? "Images can't be saved to Slack from Avazal yet"
    : undefined;
};

const writableToken = (token: string) =>
  isMentionToken(token) || isSlackDateToken(token);

export const canvasWriteIssue = (
  markdown: string,
  { richWrites }: CanvasWriteOptions
): string | undefined =>
  canvasReadIssue(markdown) ??
  (richWrites ? undefined : richIssue(markdown)) ??
  (writtenTokens(markdown).every(writableToken)
    ? undefined
    : "Slack has no verified write syntax for @here, user group and date tokens");

const withoutPositions = (key: string, value: unknown) =>
  key === "position" ? undefined : value;

const structureOf = (blocks: readonly Block[]): unknown[] =>
  blocks.flatMap((block): unknown[] =>
    block.kind === "markdown"
      ? [...(block.root.children ?? [])]
      : [{ div: block.open, blocks: structureOf(block.blocks) }]
  );

export const canvasStructure = (markdown: string): string | undefined => {
  const analysis = analyze(markdown);
  const compact = blocksOf(
    compactMaskedTokens(maskSlackTokens(markdown).masked)
  );
  if (analysis === undefined || compact === undefined) {
    return;
  }
  return JSON.stringify(
    {
      blocks: structureOf(compact),
      tokens: analysis.tokens.map((raw, index) =>
        analysis.textTokens.has(index) ? slackTokenIdentity(raw) : raw
      ),
    },
    withoutPositions
  );
};

export const slackEditMarkdown = (markdown: string): string => {
  const analysis = analyze(markdown);
  const { masked, tokens } = maskSlackTokens(markdown);
  if (analysis === undefined) {
    return markdown;
  }
  return restoreSlackTokens(
    masked,
    tokens.map((raw, index) =>
      analysis.textTokens.has(index) ? slackEditToken(raw) : raw
    )
  );
};
