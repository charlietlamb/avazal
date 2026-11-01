import type { MarkdownNode, RemarkPluginRaw } from "@milkdown/kit/transformer";
import { type SourceStart, splitFencedDivs } from "@/documents/fenced-divs";
import { SLACK_TOKEN } from "@/documents/slack-tokens";

const MASK_START = String.fromCodePoint(0xe0_00);
const MASK_FILL = String.fromCodePoint(0xe0_01);
const MASK_END = String.fromCodePoint(0xe0_02);
const MASK_SOURCE = `${MASK_START}(\\d+)${MASK_FILL}*${MASK_END}`;
const MASK = new RegExp(MASK_SOURCE, "g");
const MASK_PARTS = new RegExp(MASK_SOURCE);

type Parse = (markdown: string) => MarkdownNode;

interface FlowState {
  containerFlow(parent: MarkdownNode, info: unknown): string;
}

const maskTokens = (markdown: string) => {
  const tokens: string[] = [];
  if (markdown.includes(MASK_START)) {
    return { masked: markdown, tokens };
  }
  const masked = markdown.replace(SLACK_TOKEN, (raw) => {
    const index = String(tokens.push(raw) - 1);
    const fill = MASK_FILL.repeat(Math.max(0, raw.length - index.length - 2));
    return `${MASK_START}${index}${fill}${MASK_END}`;
  });
  return { masked, tokens };
};

const restore = (value: string, tokens: readonly string[]) =>
  value.replace(MASK, (_, index: string) => tokens[Number(index)] ?? "");

const splitText = (value: string, tokens: readonly string[]) =>
  value.split(MASK_PARTS).flatMap((part, index) => {
    if (index % 2 === 1) {
      return [{ type: "slackToken", value: tokens[Number(part)] ?? "" }];
    }
    return part === "" ? [] : [{ type: "text", value: part }];
  });

const unmask = (
  node: MarkdownNode,
  tokens: readonly string[]
): MarkdownNode[] => {
  if (node.type === "text" && typeof node.value === "string") {
    return splitText(node.value, tokens);
  }
  for (const [key, value] of Object.entries(node)) {
    if (key !== "type" && typeof value === "string") {
      node[key] = restore(value, tokens);
    }
  }
  if (node.children !== undefined) {
    node.children = node.children.flatMap((child) => unmask(child, tokens));
  }
  return [node];
};

interface Point {
  line?: number;
  offset?: number;
}

const shiftPoint = (point: Point | undefined, by: SourceStart) => {
  if (point?.line !== undefined) {
    point.line += by.line;
  }
  if (point?.offset !== undefined) {
    point.offset += by.offset;
  }
};

const shift = (node: MarkdownNode, by: SourceStart) => {
  shiftPoint(node.position?.start, by);
  shiftPoint(node.position?.end, by);
  for (const child of node.children ?? []) {
    shift(child, by);
  }
};

const offsetBy = (base: SourceStart, start: SourceStart): SourceStart => ({
  line: base.line + start.line,
  offset: base.offset + start.offset,
});

const parseBlocks = (
  parse: Parse,
  markdown: string,
  base: SourceStart
): MarkdownNode[] =>
  splitFencedDivs(markdown).segments.flatMap((segment) => {
    const start = offsetBy(base, segment.start);
    if (segment.kind === "div") {
      return [
        {
          type: "callout",
          open: segment.open,
          close: segment.close,
          padded: segment.padded,
          children: parseBlocks(parse, segment.body, start),
        },
      ];
    }
    const children = parse(segment.markdown).children ?? [];
    for (const child of children) {
      shift(child, start);
    }
    return children;
  });

const parseCanvas =
  (parse: Parse) =>
  (markdown: string): MarkdownNode => {
    const { masked, tokens } = maskTokens(markdown);
    const root = {
      type: "root",
      children: parseBlocks(parse, masked, { line: 0, offset: 0 }),
    };
    return tokens.length === 0 ? root : (unmask(root, tokens)[0] ?? root);
  };

const callout = (
  node: MarkdownNode,
  _parent: unknown,
  state: FlowState,
  info: unknown
) => {
  const separator = node.padded === true ? "\n\n" : "\n";
  return [node.open, state.containerFlow(node, info), node.close].join(
    separator
  );
};

const slackToken = (node: MarkdownNode) => String(node.value ?? "");

export const remarkCanvas: RemarkPluginRaw<Record<string, never>> =
  function remarkCanvas() {
    const parse = this.parser;
    if (parse !== undefined) {
      this.parser = (markdown, file) =>
        parseCanvas((source) => parse(source, file) as MarkdownNode)(markdown);
    }
    const data = this.data();
    const extensions = data.toMarkdownExtensions ?? [];
    const handlers = { callout, slackToken } as NonNullable<
      (typeof extensions)[number]["handlers"]
    >;
    data.toMarkdownExtensions = [...extensions, { handlers }];
  };
