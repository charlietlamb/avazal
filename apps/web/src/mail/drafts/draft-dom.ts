import type { Gap } from "@avazal/schema/mail/ai";
import type { DraftSegment } from "@/mail/drafts/draft-body";

const GAP_ATTRIBUTE = "data-gap-id";
const PARAGRAPH_ATTRIBUTE = "data-paragraph";
const PARAGRAPH_BREAK = "\n\n";

export const gapAttributes = (id: number) => ({ [GAP_ATTRIBUTE]: String(id) });

export const PARAGRAPH = { [PARAGRAPH_ATTRIBUTE]: "" } as const;

const isParagraph = (node: Node): node is Element =>
  node instanceof Element && node.hasAttribute(PARAGRAPH_ATTRIBUTE);

const gapIdOf = (element: Element) => {
  const raw = element.getAttribute(GAP_ATTRIBUTE);
  return raw === null ? null : Number(raw);
};

const nodeText = (node: Node): string => {
  if (node.nodeName === "BR") {
    return "\n";
  }
  const inner = [...node.childNodes].map(nodeText).join("");
  return node.nodeName === "DIV" ? `\n${inner}` : (node.textContent ?? inner);
};

const appendText = (segments: DraftSegment[], text: string) => {
  const last = segments.at(-1);
  if (last?.kind === "text") {
    segments[segments.length - 1] = { kind: "text", text: last.text + text };
    return;
  }
  segments.push({ kind: "text", text });
};

const readNodes = (
  segments: DraftSegment[],
  nodes: Iterable<Node>,
  byId: ReadonlyMap<number, Gap>
) => {
  for (const node of nodes) {
    const gap =
      node instanceof Element ? byId.get(gapIdOf(node) ?? Number.NaN) : null;
    if (gap && node instanceof Element) {
      const value = node.querySelector("input")?.value ?? "";
      segments.push({ kind: "gap", gap, value });
    } else {
      appendText(segments, nodeText(node));
    }
  }
};

export const readSegments = (
  root: HTMLElement,
  gaps: readonly Gap[]
): readonly DraftSegment[] => {
  const byId = new Map(gaps.map((gap) => [gap.id, gap]));
  const segments: DraftSegment[] = [];
  [...root.childNodes].forEach((node, index) => {
    if (!isParagraph(node)) {
      readNodes(segments, [node], byId);
      return;
    }
    if (index > 0) {
      appendText(segments, PARAGRAPH_BREAK);
    }
    readNodes(segments, node.childNodes, byId);
  });
  return segments;
};

const gapElements = (root: HTMLElement) => [
  ...root.querySelectorAll(`[${GAP_ATTRIBUTE}]`),
];

export const gapsAfterCaret = (root: HTMLElement): readonly number[] => {
  const selection = root.ownerDocument.getSelection();
  const range =
    selection !== null && selection.rangeCount > 0
      ? selection.getRangeAt(0)
      : null;
  if (range === null || !root.contains(range.startContainer)) {
    return [];
  }
  return gapElements(root)
    .filter((element) => range.comparePoint(element, 0) > 0)
    .flatMap((element) => {
      const id = gapIdOf(element);
      return id === null ? [] : [id];
    });
};

const gapInput = (root: HTMLElement, id: number) =>
  root.querySelector<HTMLInputElement>(`[${GAP_ATTRIBUTE}="${id}"] input`);

export const focusGap = (root: HTMLElement, id: number) => {
  const input = gapInput(root, id);
  input?.focus();
  input?.select();
};

export const focusedGap = (root: HTMLElement): number | null => {
  const active = root.ownerDocument.activeElement;
  const chip = active?.closest(`[${GAP_ATTRIBUTE}]`);
  return chip && root.contains(chip) ? gapIdOf(chip) : null;
};

export const setGapValue = (root: HTMLElement, id: number, value: string) => {
  const input = gapInput(root, id);
  if (input) {
    input.value = value;
  }
};

export const replaceText = (root: HTMLElement, text: string) => {
  const paragraph = root.ownerDocument.createElement("div");
  paragraph.setAttribute(PARAGRAPH_ATTRIBUTE, "");
  paragraph.textContent = text;
  root.replaceChildren(paragraph);
  root.focus();
  root.ownerDocument.getSelection()?.setPosition(paragraph, 1);
};

const caretRange = (root: HTMLElement) => {
  const selection = root.ownerDocument.getSelection();
  const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
  return range?.collapsed && root.contains(range.startContainer) ? range : null;
};

export const textBeforeCaret = (root: HTMLElement): string | null => {
  const caret = caretRange(root);
  if (caret === null) {
    return null;
  }
  const start = caret.startContainer;
  const paragraph =
    (start instanceof Element ? start : start.parentElement)?.closest(
      `[${PARAGRAPH_ATTRIBUTE}]`
    ) ?? root;
  const before = root.ownerDocument.createRange();
  before.setStart(paragraph, 0);
  before.setEnd(caret.startContainer, caret.startOffset);
  return before.toString();
};

export const replaceBeforeCaret = (
  root: HTMLElement,
  length: number,
  text: string
) => {
  const caret = caretRange(root);
  const node = caret?.startContainer;
  if (caret === null || !(node instanceof Text) || caret.startOffset < length) {
    return;
  }
  const selection = root.ownerDocument.getSelection();
  const target = root.ownerDocument.createRange();
  target.setStart(node, caret.startOffset - length);
  target.setEnd(node, caret.startOffset);
  selection?.removeAllRanges();
  selection?.addRange(target);
  root.ownerDocument.execCommand("insertText", false, text);
};
