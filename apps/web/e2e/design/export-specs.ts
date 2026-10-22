import { renameSync, writeFileSync } from "node:fs";
import {
  type Artboard,
  readArtboards,
  referencePath,
  type Spec,
  type SpecElement,
  specPath,
} from "./artboards";
import { openPaper, type PaperClient, type PaperStyles } from "./paper-client";
import { loadTree, type PaperNode, walk } from "./paper-tree";
import { normalizeStyles, TEXT_STYLE_KEYS } from "./styles";
import { DESIGN_PREFIX } from "./tag-layers";

const ARTBOARD_WIDTH = 1440;
const ARTBOARD_HEIGHT = 900;
const ROUNDING = 100;

const round = (value: number): number =>
  Math.round(value * ROUNDING) / ROUNDING;

const taggedNodes = (tree: PaperNode): PaperNode[] => {
  const found: PaperNode[] = [];
  walk(tree, (node) => {
    if (node.name.startsWith(DESIGN_PREFIX)) {
      found.push(node);
    }
  });
  return found;
};

const soleText = (node: PaperNode): PaperNode | undefined => {
  const [first] = node.children;
  return node.children.length === 1 && first?.type === "Text"
    ? first
    : undefined;
};

const withTextStyles = (
  own: PaperStyles,
  text: PaperStyles | undefined
): PaperStyles => {
  if (text === undefined) {
    return own;
  }
  const merged: Record<string, string> = { ...own };
  for (const key of TEXT_STYLE_KEYS) {
    const value = text[key];
    if (merged[key] === undefined && value !== undefined) {
      merged[key] = value;
    }
  }
  return merged;
};

const exportSpec = async (
  paper: PaperClient,
  board: Artboard,
  boardId: string
): Promise<Spec> => {
  const tree = await loadTree(paper, boardId);
  const origin = await paper.nodeInfo(boardId);
  const nodes = taggedNodes(tree);
  const textIds = nodes
    .map((node) => soleText(node)?.id)
    .filter((id): id is string => id !== undefined);
  const styles = await paper.styles([
    ...nodes.map((node) => node.id),
    ...textIds,
  ]);
  const infos = await Promise.all(nodes.map((node) => paper.nodeInfo(node.id)));
  const indexes = new Map<string, number>();
  const elements: SpecElement[] = [];
  nodes.forEach((node, position) => {
    const info = infos[position];
    if (info === undefined || !info.isVisible) {
      return;
    }
    const key = node.name.slice(DESIGN_PREFIX.length);
    const index = indexes.get(key) ?? 0;
    indexes.set(key, index + 1);
    const text = soleText(node);
    const own = styles[node.id] ?? {};
    const textStyles = text === undefined ? undefined : styles[text.id];
    elements.push({
      key,
      index,
      box: {
        x: round((info.worldX ?? 0) - (origin.worldX ?? 0)),
        y: round((info.worldY ?? 0) - (origin.worldY ?? 0)),
        width: round(info.width ?? 0),
        height: round(info.height ?? 0),
      },
      styles: normalizeStyles(withTextStyles(own, textStyles)),
    });
  });
  return {
    artboard: board.name,
    url: board.url,
    width: ARTBOARD_WIDTH,
    height: ARTBOARD_HEIGHT,
    elements,
  };
};

const exportReference = async (
  paper: PaperClient,
  board: Artboard,
  boardId: string
): Promise<void> => {
  const result = await paper.call<{
    exports: { nodeId: string; filePath: string }[];
  }>("export", { nodes: { [boardId]: [{ format: "png", scale: "2x" }] } });
  const file = result.exports.find((entry) => entry.nodeId === boardId);
  if (file === undefined) {
    throw new Error(`Paper did not export ${board.slug}`);
  }
  renameSync(file.filePath, referencePath(board.slug));
};

const main = async (): Promise<void> => {
  const only = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
  const skipImages = process.argv.includes("--specs-only");
  const paper = await openPaper();
  try {
    for (const board of readArtboards()) {
      if (board.skipped || board.id === null) {
        continue;
      }
      if (only.length > 0 && !only.includes(board.slug)) {
        continue;
      }
      const spec = await exportSpec(paper, board, board.id);
      writeFileSync(specPath(board.slug), `${JSON.stringify(spec, null, 2)}\n`);
      if (!skipImages) {
        await exportReference(paper, board, board.id);
      }
      console.log(`${board.slug}: ${spec.elements.length} elements`);
    }
  } finally {
    paper.close();
  }
};

await main();
process.exit(0);
