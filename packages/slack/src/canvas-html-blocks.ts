export type CanvasBlockKind =
  | "h1"
  | "h2"
  | "h3"
  | "p"
  | "list"
  | "quote"
  | "code"
  | "hr"
  | "table"
  | "other";

export interface CanvasHtmlBlock {
  readonly id: string | undefined;
  readonly kind: CanvasBlockKind;
}

interface Element {
  readonly attributes: string;
  readonly inner: string;
  readonly tag: string;
}

const ROOT = /^\s*<div class="quip-canvas-content">([\s\S]*)<\/div>\s*$/;
const TAG = /<(\/?)([a-z][a-z0-9]*)([^>]*?)(\/?)>/gi;
const VOID = new Set(["br", "hr", "img", "input"]);
const ID = /\bid=["']([^"']+)["']/;
const LIST_ID = /<[uo]l\b[^>]*\bid=["']([^"']+)["']/;
const HEADINGS = new Set(["h1", "h2", "h3"]);

interface Scan {
  depth: number;
  readonly elements: Element[];
  open: { tag: string; attributes: string; start: number } | undefined;
}

const close = (scan: Scan, html: string, index: number) => {
  scan.depth -= 1;
  if (scan.depth === 0 && scan.open !== undefined) {
    scan.elements.push({
      ...scan.open,
      inner: html.slice(scan.open.start, index),
    });
    scan.open = undefined;
  }
};

const enter = (scan: Scan, tag: string, attributes: string, end: number) => {
  if (scan.depth === 0) {
    scan.open = { tag, attributes, start: end };
  }
  scan.depth += 1;
};

const topLevel = (html: string): Element[] | undefined => {
  const scan: Scan = { depth: 0, elements: [], open: undefined };
  for (const match of html.matchAll(TAG)) {
    const [whole, closing, rawTag = "", attributes = "", selfClosing] = match;
    const tag = rawTag.toLowerCase();
    const index = match.index ?? 0;
    if (closing) {
      close(scan, html, index);
    } else if (VOID.has(tag) || selfClosing) {
      if (scan.depth === 0) {
        scan.elements.push({ tag, attributes, inner: "" });
      }
    } else {
      enter(scan, tag, attributes, index + whole.length);
    }
    if (scan.depth < 0) {
      return;
    }
  }
  return scan.depth === 0 ? scan.elements : undefined;
};

const textOf = (inner: string) => inner.replace(/<[^>]*>/g, "").trim();

const blockOf = (element: Element): CanvasHtmlBlock | undefined => {
  const id = ID.exec(element.attributes)?.[1];
  if (HEADINGS.has(element.tag)) {
    return { kind: element.tag as CanvasBlockKind, id };
  }
  if (element.tag === "p") {
    if (element.attributes.includes("prettyprint")) {
      return { kind: "code", id: undefined };
    }
    return textOf(element.inner) === "" && !element.inner.includes("<")
      ? undefined
      : { kind: "p", id };
  }
  if (element.tag === "div" && LIST_ID.test(element.inner)) {
    return { kind: "list", id: LIST_ID.exec(element.inner)?.[1] };
  }
  if (element.tag === "blockquote") {
    return { kind: "quote", id: undefined };
  }
  if (element.tag === "hr" || element.tag === "table") {
    return { kind: element.tag, id: undefined };
  }
  return { kind: "other", id: undefined };
};

export const canvasHtmlBlocks = (
  html: string
): readonly CanvasHtmlBlock[] | undefined => {
  const body = ROOT.exec(html)?.[1];
  const elements = body === undefined ? undefined : topLevel(body);
  if (elements === undefined || elements[0]?.tag !== "h1") {
    return;
  }
  const blocks: CanvasHtmlBlock[] = [];
  for (const element of elements.slice(1)) {
    const block = blockOf(element);
    if (
      block === undefined ||
      (block.kind === "code" && blocks.at(-1)?.kind === "code")
    ) {
      continue;
    }
    blocks.push(block);
  }
  return blocks;
};
