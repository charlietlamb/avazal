import { SlackError } from "../http/params";

export interface FakeCanvasBlocks {
  ids: string[];
  next: number;
}

interface BlockCanvas {
  blocks: FakeCanvasBlocks;
  readonly id: string;
  markdown: string;
}

export type BlockChange =
  | {
      readonly operation: "replace";
      readonly section_id: string;
      readonly markdown: string;
    }
  | {
      readonly operation: "insert_after" | "insert_before";
      readonly section_id: string;
      readonly markdown: string;
    }
  | { readonly operation: "insert_at_start"; readonly markdown: string }
  | { readonly operation: "delete"; readonly section_id: string };

const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const HEADING = /^(#{1,3}) (.*)$/;
const LIST = /^\s*(?:[-*+]|\d+[.)])\s/;

const fakeCanvasBlocks = (markdown: string): string[] => {
  const blocks: string[] = [];
  let current: string[] = [];
  let fenced = false;
  for (const line of markdown.split("\n")) {
    if (FENCE.test(line)) {
      fenced = !fenced;
    }
    if (!fenced && line.trim() === "") {
      if (current.length > 0) {
        blocks.push(current.join("\n"));
      }
      current = [];
    } else {
      current.push(line);
    }
  }
  if (current.length > 0) {
    blocks.push(current.join("\n"));
  }
  return blocks;
};

const newId = (canvas: BlockCanvas) => {
  canvas.blocks.next += 1;
  return `temp:C:${canvas.id}${canvas.blocks.next}`;
};

const synced = (canvas: BlockCanvas) => {
  const blocks = fakeCanvasBlocks(canvas.markdown);
  if (blocks.length !== canvas.blocks.ids.length) {
    canvas.blocks.ids = blocks.map(() => newId(canvas));
  }
  return blocks;
};

const escapeHtml = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

const blockHtml = (block: string, id: string) => {
  const heading = HEADING.exec(block);
  if (heading) {
    const tag = `h${heading[1]?.length ?? 1}`;
    return `<${tag} id="${id}">${escapeHtml(heading[2] ?? "")}</${tag}>`;
  }
  if (FENCE.test(block)) {
    return block
      .split("\n")
      .slice(1, -1)
      .map((line) => `<p class="prettyprint line">${escapeHtml(line)}</p>`)
      .join("");
  }
  if (LIST.test(block)) {
    const items = block
      .split("\n")
      .map((line, index) => `<li id='${id}-${index}'>${escapeHtml(line)}</li>`)
      .join("");
    return `<div class="list"><ul id='${id}'>${items}</ul></div>`;
  }
  return `<p id="${id}" class="line">${escapeHtml(block)}</p>`;
};

export const fakeCanvasHtml = (canvas: BlockCanvas, title: string) => {
  const blocks = synced(canvas);
  const body = blocks
    .map((block, index) => blockHtml(block, canvas.blocks.ids[index] ?? ""))
    .join("");
  return `<div class="quip-canvas-content"><h1 id="temp:C:${canvas.id}title">${escapeHtml(title)}</h1>${body}</div>`;
};

const MARKUP = /^#{1,3} |^\s*(?:[-*+]|\d+[.)])\s|[*_~`]/gm;

export const fakeCanvasSections = (canvas: BlockCanvas) =>
  synced(canvas).flatMap((block, index) => {
    const id = canvas.blocks.ids[index] ?? "";
    const section = { id, text: block.replace(MARKUP, "") };
    return LIST.test(block)
      ? [
          section,
          ...block.split("\n").map((line, item) => ({
            id: `${id}-${item}`,
            text: line.replace(MARKUP, ""),
          })),
        ]
      : [section];
  });

export const applyFakeBlockChange = (
  canvas: BlockCanvas,
  change: BlockChange
) => {
  const blocks = synced(canvas);
  const { ids } = canvas.blocks;
  if (change.operation === "insert_at_start") {
    blocks.unshift(change.markdown);
    ids.unshift(newId(canvas));
  } else {
    const index = ids.indexOf(change.section_id);
    if (index < 0) {
      throw new SlackError({ code: "invalid_arguments" });
    }
    if (change.operation === "delete") {
      blocks.splice(index, 1);
      ids.splice(index, 1);
    } else if (change.operation === "replace") {
      blocks[index] = change.markdown;
    } else {
      const at = change.operation === "insert_after" ? index + 1 : index;
      blocks.splice(at, 0, change.markdown);
      ids.splice(at, 0, newId(canvas));
    }
  }
  const expanded = blocks.map((block) => fakeCanvasBlocks(block));
  canvas.blocks.ids = expanded.flatMap((parts, index) =>
    parts.map((_, part) =>
      part === 0 ? (ids[index] ?? newId(canvas)) : newId(canvas)
    )
  );
  canvas.markdown = expanded.flat().join("\n\n");
};
