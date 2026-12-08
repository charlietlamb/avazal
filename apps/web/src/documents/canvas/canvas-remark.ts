import {
  type SourceStart,
  splitFencedDivs,
} from "@avazal/slack/canvas/canvas-fences";
import {
  MASKED_TOKEN_PARTS,
  maskSlackTokens,
  restoreSlackTokens,
} from "@avazal/slack/canvas/canvas-tokens";
import type { MarkdownNode, RemarkPluginRaw } from "@milkdown/kit/transformer";
import { dedentedListLines } from "@/documents/editor/orphan-lists";

type Parse = (markdown: string) => MarkdownNode;

interface FlowState {
  containerFlow(parent: MarkdownNode, info: unknown): string;
}

const splitText = (value: string, tokens: readonly string[]) =>
  value.split(MASKED_TOKEN_PARTS).flatMap((part, index) => {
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
      node[key] = restoreSlackTokens(value, tokens);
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

const stripPositions = (node: MarkdownNode) => {
  node.position = undefined;
  for (const child of node.children ?? []) {
    stripPositions(child);
  }
};

const orphanList = (
  parse: Parse,
  node: MarkdownNode,
  markdown: string
): MarkdownNode => {
  const start = node.position?.start?.offset;
  const end = node.position?.end?.offset;
  if (node.type !== "code" || start === undefined || end === undefined) {
    return node;
  }
  const lines = dedentedListLines(markdown.slice(start, end).split("\n"));
  const parsed = lines === null ? [] : (parse(lines.join("\n")).children ?? []);
  const [list] = parsed;
  if (parsed.length !== 1 || list?.type !== "list") {
    return node;
  }
  stripPositions(list);
  list.position = node.position;
  return list;
};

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
          padStart: segment.padStart,
          padEnd: segment.padEnd,
          tightBefore: segment.tightBefore,
          tightAfter: segment.tightAfter,
          position: {
            start: { offset: base.offset + segment.outer.start },
            end: { offset: base.offset + segment.outer.end },
          } as MarkdownNode["position"],
          children: parseBlocks(parse, segment.body, start),
        },
      ];
    }
    const children = (parse(segment.markdown).children ?? []).map((child) =>
      orphanList(parse, child, segment.markdown)
    );
    for (const child of children) {
      shift(child, start);
    }
    return children;
  });

const parseCanvas =
  (parse: Parse) =>
  (markdown: string): MarkdownNode => {
    const { masked, tokens } = maskSlackTokens(markdown);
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
  const flow = state.containerFlow(node, info);
  return [
    node.open,
    ...(node.padStart === true ? [""] : []),
    ...(flow === "" ? [] : [flow]),
    ...(node.padEnd === true ? [""] : []),
    node.close,
  ].join("\n");
};

interface FlowNode {
  readonly tightAfter?: unknown;
  readonly tightBefore?: unknown;
  readonly type: string;
}

const tightCallout = (node: FlowNode, side: "tightAfter" | "tightBefore") =>
  node.type === "callout" && node[side] === true;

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
    data.toMarkdownExtensions = [
      ...extensions,
      {
        handlers,
        join: [
          (left, right) =>
            tightCallout(left, "tightAfter") ||
            tightCallout(right, "tightBefore")
              ? 0
              : undefined,
        ],
      },
    ];
  };
