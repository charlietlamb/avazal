import type { PaperClient } from "./paper-client";

export interface PaperNode {
  readonly children: PaperNode[];
  readonly height: number | null;
  readonly id: string;
  readonly name: string;
  readonly text: string | null;
  readonly type: string;
  readonly width: number | null;
}

interface MutableNode extends PaperNode {
  text: string | null;
}

const NODE_LINE =
  /^( *)(\w+) "(.*)" \(([0-9A-Z]+-\d+)\) ([\d.?]+)×([\d.?]+)(?: "([\s\S]*))?$/;
const TRUNCATED_LINE = /^ *\.\.\. \d+ children$/;
const INDENT = 2;
const TREE_DEPTH = 10;

const dimension = (raw: string): number | null =>
  raw === "?" ? null : Number(raw);

const stripClosingQuote = (raw: string): string =>
  raw.endsWith('"') ? raw.slice(0, -1) : raw;

const toNode = (match: RegExpExecArray): MutableNode => {
  const [, , type, name, id, width, height, text] = match;
  return {
    type: type ?? "",
    name: name ?? "",
    id: id ?? "",
    width: dimension(width ?? "?"),
    height: dimension(height ?? "?"),
    text: text === undefined ? null : stripClosingQuote(text),
    children: [],
  };
};

const continueText = (last: MutableNode | null, line: string): void => {
  if (TRUNCATED_LINE.test(line) || last === null || last.text === null) {
    return;
  }
  last.text = `${last.text}\n${stripClosingQuote(line)}`;
};

const parseTreeSummary = (summary: string): PaperNode => {
  const stack: { readonly depth: number; readonly node: MutableNode }[] = [];
  let root: MutableNode | null = null;
  let last: MutableNode | null = null;
  for (const line of summary.split("\n")) {
    const match = NODE_LINE.exec(line);
    if (match === null) {
      continueText(last, line);
      continue;
    }
    const node = toNode(match);
    const depth = (match[1]?.length ?? 0) / INDENT;
    while (stack.length > 0 && (stack.at(-1)?.depth ?? 0) >= depth) {
      stack.pop();
    }
    const parent = stack.at(-1);
    if (parent === undefined) {
      root = node;
    } else {
      parent.node.children.push(node);
    }
    stack.push({ depth, node });
    last = node;
  }
  if (root === null) {
    throw new Error("Empty tree summary");
  }
  return root;
};

export const loadTree = async (
  paper: PaperClient,
  nodeId: string
): Promise<PaperNode> => {
  const result = await paper.call<{ summary: string }>("get_tree_summary", {
    nodeId,
    depth: TREE_DEPTH,
  });
  return parseTreeSummary(result.summary);
};

export const walk = (
  node: PaperNode,
  visit: (node: PaperNode, parent: PaperNode | null) => void,
  parent: PaperNode | null = null
): void => {
  visit(node, parent);
  for (const child of node.children) {
    walk(child, visit, node);
  }
};

const descendants = (node: PaperNode): PaperNode[] => {
  const found: PaperNode[] = [];
  walk(node, (current) => {
    if (current !== node) {
      found.push(current);
    }
  });
  return found;
};

export const texts = (node: PaperNode): string[] =>
  descendants(node)
    .filter((child) => child.type === "Text")
    .map((child) => child.text ?? "");
