import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { gfm } from "micromark-extension-gfm";
import {
  type FencedSegment,
  fencedDivClass,
  outsideCode,
  splitFencedDivs,
  withoutCode,
} from "./canvas-fences";
import { isSlackEmbedUrl, slackFileImageId } from "./canvas-images";
import {
  compactMaskedTokens,
  isSlackDateToken,
  isSubteamToken,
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
const RAW_SYNTAX =
  /<(?![a-z][a-z0-9+.-]{1,31}:[^\s<>]*>|[^\s<>@]+@[^\s<>]+>)[a-z/!?]/i;
const ESCAPE_OR_ENTITY =
  /\\([!-/:-@[-`{-~])|&(?:#\d{1,7}|#x[0-9a-f]{1,6}|[a-z][a-z0-9]{1,31});/gi;
const RELATIVE_LINK = /\]\((?![a-z][a-z0-9+.-]*:)/i;

interface Point {
  readonly offset?: number;
}

interface Node {
  readonly alt?: string | null;
  readonly children?: readonly Node[];
  readonly depth?: number;
  readonly ordered?: boolean | null;
  readonly position?: { readonly start: Point; readonly end: Point };
  readonly start?: number | null;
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

const SLACK_REWRITES: Readonly<Record<string, (node: Node) => boolean>> = {
  heading: (node) => (node.depth ?? 0) > MAX_HEADING_DEPTH,
  list: (node) => node.ordered === true && (node.start ?? 1) !== 1,
  html: () => true,
  image: (node) => !isSlackEmbedUrl(node.url ?? ""),
  paragraph: (node) => (node.children ?? []).length > 1 && has(node, ["image"]),
};

const SLACK_REWRITE_REASONS: Readonly<Record<string, string>> = {
  heading: "Slack refuses headings below level 3",
  list: "Slack renumbers numbered lists from 1",
  html: "Slack shows raw HTML as literal text",
  image: "Only images stored in Slack can be saved to a canvas",
  paragraph:
    "Slack turns images inside text into links, so keep each image on its own line",
};

const rewriteIssue = (node: Node) =>
  SLACK_REWRITES[node.type]?.(node) === true
    ? SLACK_REWRITE_REASONS[node.type]
    : undefined;

const nodeIssue = (node: Node): string | undefined => {
  switch (node.type) {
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
      rewriteIssue(node) ??
      nodeIssue(node) ??
      (contained ? CONTAINED[container] : undefined);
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
    return "Slack shows raw HTML as literal text";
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

const decodedEntity = (entity: string) => {
  const paragraph: Node | undefined = parse(entity).children[0];
  return paragraph?.children?.[0]?.value ?? entity;
};

const slackUnescaped = (markdown: string) => {
  const { masked, tokens } = maskSlackTokens(markdown);
  return restoreSlackTokens(
    outsideCode(masked, (text) =>
      text.replace(
        ESCAPE_OR_ENTITY,
        (raw, escaped: string | undefined) => escaped ?? decodedEntity(raw)
      )
    ),
    tokens
  );
};

const escapeIssue = (markdown: string) =>
  canvasStructure(slackUnescaped(markdown)) === canvasStructure(markdown)
    ? undefined
    : "Slack drops backslash escapes and decodes entities, which would change how this text reads";

const dateIssue = (markdown: string) =>
  writtenTokens(markdown).some(isSlackDateToken)
    ? "Slack refuses date chips sent through its API, so edit dates in Slack"
    : undefined;

const tokenIssue = (markdown: string) =>
  writtenTokens(markdown).some(isSubteamToken)
    ? "Slack user group mentions have not been verified for canvas writes"
    : undefined;

export const canvasWriteIssue = (
  markdown: string,
  { richWrites }: CanvasWriteOptions
): string | undefined =>
  canvasReadIssue(markdown) ??
  (richWrites ? undefined : richIssue(markdown)) ??
  dateIssue(markdown) ??
  tokenIssue(markdown) ??
  escapeIssue(markdown);

const withoutPositions = (key: string, value: unknown) =>
  key === "position" ? undefined : value;

const canonicalChildren = (children: readonly Node[]): Node[] =>
  children.reduce<Node[]>((merged, child) => {
    const node = canonical(child);
    const last = merged.at(-1);
    if (node.type === "text" && last?.type === "text") {
      merged[merged.length - 1] = {
        type: "text",
        value: `${last.value ?? ""}${node.value ?? ""}`,
      };
    } else {
      merged.push(node);
    }
    return merged;
  }, []);

const canonical = (node: Node): Node => {
  if (node.type === "break") {
    return { type: "text", value: "\n" };
  }
  if (node.type === "image" && slackFileImageId(node.url ?? "") !== undefined) {
    return { ...node, alt: "" };
  }
  return node.children === undefined
    ? node
    : { ...node, children: canonicalChildren(node.children) };
};

const structureOf = (blocks: readonly Block[]): unknown[] =>
  blocks.flatMap((block): unknown[] =>
    block.kind === "markdown"
      ? canonicalChildren(block.root.children ?? [])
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

const withHardBreaks = (markdown: string) => {
  const root: Node = parse(markdown);
  let result = markdown;
  const ranges = [...nodesOf(root)]
    .filter((node) => node.type === "text" && (node.value ?? "").includes("\n"))
    .map((node) => ({
      start: node.position?.start.offset ?? 0,
      end: node.position?.end.offset ?? 0,
    }))
    .sort((left, right) => right.start - left.start);
  for (const { start, end } of ranges) {
    result =
      result.slice(0, start) +
      result.slice(start, end).replaceAll("\n", "\\\n") +
      result.slice(end);
  }
  return result;
};

const isBlank = (text: string, edge: "first" | "last") => {
  const lines = text.split("\n");
  return (edge === "first" ? lines[0] : lines.at(-1))?.trim() === "";
};

const slackEditBlocks = (masked: string, root: boolean): string => {
  const parts = splitFencedDivs(masked).segments.map((segment) => ({
    div: root && segment.kind === "div",
    text:
      segment.kind === "markdown"
        ? withHardBreaks(segment.markdown)
        : [
            segment.open,
            slackEditBlocks(segment.body, false),
            segment.close,
          ].join("\n"),
  }));
  return parts
    .map((part, index) => {
      const previous = parts[index - 1];
      if (previous === undefined) {
        return part.text;
      }
      const tight =
        (part.div || previous.div) &&
        !isBlank(previous.text, "last") &&
        !isBlank(part.text, "first");
      return `${tight ? "\n\n" : "\n"}${part.text}`;
    })
    .join("");
};

export const slackEditMarkdown = (markdown: string): string => {
  const analysis = analyze(markdown);
  const { masked, tokens } = maskSlackTokens(markdown);
  if (analysis === undefined) {
    return markdown;
  }
  return restoreSlackTokens(
    slackEditBlocks(masked, true),
    tokens.map((raw, index) =>
      analysis.textTokens.has(index) ? slackEditToken(raw) : raw
    )
  );
};
