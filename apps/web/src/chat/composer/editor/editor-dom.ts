import {
  NBSP,
  plainSpaces,
  ZERO_WIDTH_SPACE,
} from "@/chat/composer/editor/chars";
import type { TextRange } from "@/chat/composer/editor/composer-state";
import { TOKEN_ATTRIBUTE } from "@/chat/composer/editor/composer-tokens";
import type { LinkShortcut } from "@/chat/composer/rich-text/links";
import type { MarkupSpan } from "@/chat/composer/rich-text/markup-inline";
import {
  STYLE_TAG,
  type StyleKey,
  styleOfTag,
} from "@/chat/composer/rich-text/text-styles";

const TEXT_NODE = 3;

export interface Caret {
  readonly node: Text;
  readonly offset: number;
}

const ELEMENT_NODE = 1;

const isText = (node: Node | null): node is Text =>
  node !== null && node.nodeType === TEXT_NODE;

const isElement = (node: Node): node is Element =>
  node.nodeType === ELEMENT_NODE;

export const caretIn = (
  root: Element,
  selection: Selection | null
): Caret | null => {
  if (selection === null || !selection.isCollapsed) {
    return null;
  }
  const node = selection.anchorNode;
  return isText(node) && root.contains(node)
    ? { node, offset: selection.anchorOffset }
    : null;
};

export const textBefore = (caret: Caret) =>
  caret.node.data.slice(0, caret.offset);

const LINES = new Set(["DIV", "P"]);

export const quoteMarkerRange = (
  root: Element,
  selection: Selection | null
): Range | null => {
  const caret = caretIn(root, selection);
  if (caret === null || caret.offset !== caret.node.length) {
    return null;
  }
  const { node } = caret;
  const parent = node.parentElement;
  if (
    parent !== root &&
    !(parent?.parentElement === root && LINES.has(parent.tagName))
  ) {
    return null;
  }
  const start = node.data.lastIndexOf("\n") + 1;
  const previous = node.previousSibling;
  const next = node.nextSibling;
  if (
    (start === 0 &&
      previous !== null &&
      previous.nodeName !== "BR" &&
      !(isText(previous) && previous.data.endsWith("\n"))) ||
    (next !== null &&
      next.nodeName !== "BR" &&
      !(isText(next) && next.data.startsWith("\n"))) ||
    plainSpaces(node.data.slice(start)).trimEnd() !== ">"
  ) {
    return null;
  }
  const range = root.ownerDocument.createRange();
  range.setStart(node, start);
  range.setEnd(node, caret.offset);
  return range;
};

const isInline = (element: Element) =>
  element.tagName.toUpperCase() === "A" || styleOfTag(element.tagName) !== null;

export const outerInline = (root: Element, node: Node) => {
  let outer: Element | null = null;
  for (
    let parent = node.parentElement;
    parent !== null && parent !== root && isInline(parent);
    parent = parent.parentElement
  ) {
    outer = parent;
  }
  return outer;
};

export const startsLine = (root: Element, node: Node) => {
  let start = node;
  while (
    start.previousSibling === null &&
    start.parentElement !== null &&
    start.parentElement !== root &&
    isInline(start.parentElement)
  ) {
    start = start.parentElement;
  }
  if (start.previousSibling !== null) {
    return false;
  }
  const parent = start.parentElement;
  return (
    parent === root ||
    (parent !== null &&
      (parent.parentElement === root ||
        LINES.has(parent.tagName.toUpperCase())))
  );
};

export const startsMessage = (root: Element, node: Node) =>
  node.previousSibling === null &&
  (node === root.firstChild || node.parentNode === root.firstChild);

export const enclosing = (
  root: Element,
  node: Node | null,
  tags: ReadonlySet<string>
) => {
  let current: Node | null = node;
  while (current !== null && current !== root) {
    if (isElement(current) && tags.has(current.tagName.toUpperCase())) {
      return current;
    }
    current = current.parentNode;
  }
  return null;
};

const blank = (range: Range) =>
  range.toString().replaceAll(ZERO_WIDTH_SPACE, "") === "" &&
  range.cloneContents().querySelector(`[${TOKEN_ATTRIBUTE}]`) === null;

export const startsElement = (element: Element, selection: Selection) => {
  if (!selection.isCollapsed || selection.anchorNode === null) {
    return false;
  }
  const range = element.ownerDocument.createRange();
  range.setStart(element, 0);
  range.setEnd(selection.anchorNode, selection.anchorOffset);
  return blank(range);
};

export const endsElement = (element: Element, selection: Selection) => {
  if (!selection.isCollapsed || selection.anchorNode === null) {
    return false;
  }
  const range = element.ownerDocument.createRange();
  range.setStart(selection.anchorNode, selection.anchorOffset);
  range.setEnd(element, element.childNodes.length);
  return blank(range);
};

const collapseAfter = (selection: Selection, node: Text) => {
  selection.removeAllRanges();
  const range = node.ownerDocument.createRange();
  range.setStart(node, node.data.length);
  range.collapse(true);
  selection.addRange(range);
};

export const insertToken = (
  selection: Selection,
  range: TextRange,
  token: Element
) => {
  const doc = range.node.ownerDocument;
  const after = range.node.splitText(range.end);
  range.node.data = range.node.data.slice(0, range.start);
  const space = doc.createTextNode(NBSP);
  after.before(token, space);
  if (after.data.startsWith(" ") || after.data.startsWith(NBSP)) {
    after.data = after.data.slice(1);
  }
  collapseAfter(selection, space);
};

export const insertText = (
  selection: Selection,
  range: TextRange,
  text: string
) => {
  const after = range.node.splitText(range.end);
  range.node.data = `${range.node.data.slice(0, range.start)}${text}`;
  if (after.data.startsWith(" ") || after.data.startsWith(NBSP)) {
    after.data = after.data.slice(1);
  }
  collapseAfter(selection, range.node);
};

export const applyInlineShortcut = (
  selection: Selection,
  caret: Caret,
  shortcut: MarkupSpan
) => {
  const doc = caret.node.ownerDocument;
  const tail = caret.node.splitText(caret.offset);
  caret.node.data = caret.node.data.slice(0, shortcut.start);
  const wrapper = doc.createElement(STYLE_TAG[shortcut.style]);
  wrapper.textContent = shortcut.inner;
  const resume = doc.createTextNode(ZERO_WIDTH_SPACE);
  tail.before(wrapper, resume);
  collapseAfter(selection, resume);
};

export const applyLinkShortcut = (
  selection: Selection,
  caret: Caret,
  shortcut: LinkShortcut
) => {
  const doc = caret.node.ownerDocument;
  const data = caret.node.data;
  const tail = caret.node.splitText(caret.offset);
  caret.node.data = data.slice(0, shortcut.start);
  const link = doc.createElement("a");
  link.setAttribute("href", shortcut.url);
  link.textContent = shortcut.text;
  const rest = data.slice(shortcut.end, caret.offset);
  const resume = doc.createTextNode(rest === "" ? ZERO_WIDTH_SPACE : rest);
  tail.before(link, resume);
  collapseAfter(selection, resume);
};

export const removeLeading = (node: Text, count: number) => {
  node.data = node.data.slice(count);
};

type Format = StyleKey | "link" | "bullet" | "ordered" | "quote" | "codeBlock";

const BLOCK_FORMAT: Readonly<Record<string, Format>> = {
  UL: "bullet",
  OL: "ordered",
  BLOCKQUOTE: "quote",
  PRE: "codeBlock",
  A: "link",
};

export interface Formats {
  readonly active: ReadonlySet<Format>;
  readonly language: string | null;
}

export const NO_FORMATS: Formats = { active: new Set(), language: null };

export const formatsAt = (root: Element, node: Node | null): Formats => {
  const active = new Set<Format>();
  let language: string | null = null;
  let current: Node | null = node;
  while (current !== null && current !== root) {
    if (isElement(current)) {
      const tag = current.tagName.toUpperCase();
      const format = styleOfTag(tag) ?? BLOCK_FORMAT[tag];
      if (format !== undefined) {
        active.add(format);
      }
      if (tag === "PRE") {
        language = current.getAttribute("data-language");
      }
    }
    current = current.parentNode;
  }
  return { active, language };
};
