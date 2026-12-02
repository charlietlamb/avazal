import { escapeHtml } from "@avazal/schema/mail/content/html-escape";
import { ZERO_WIDTH_SPACE } from "@/chat/composer/editor/chars";
import { TOKEN_ATTRIBUTE } from "@/chat/composer/editor/composer-tokens";
import { enclosing, type Formats } from "@/chat/composer/editor/editor-dom";
import { shiftListItems } from "@/chat/composer/editor/editor-list-indent";
import type { BlockKind } from "@/chat/composer/rich-text/markup";

const INLINE_CODE_TAG = new Set(["CODE"]);
const CODE_BLOCK_TAG = new Set(["PRE"]);
const LIST_ITEM_TAG = new Set(["LI"]);

export type FormatCommand =
  | "bold"
  | "italic"
  | "strike"
  | "underline"
  | "code"
  | "link"
  | "bullet"
  | "ordered"
  | "indent"
  | "outdent"
  | "quote"
  | "codeBlock";

interface KeyLike {
  readonly altKey: boolean;
  readonly code: string;
  readonly ctrlKey: boolean;
  readonly key: string;
  readonly metaKey: boolean;
  readonly shiftKey: boolean;
}

const SHORTCUTS: readonly {
  readonly alt?: boolean;
  readonly command: FormatCommand;
  readonly key: string;
  readonly shift?: boolean;
}[] = [
  { key: "KeyU", shift: true, command: "link" },
  { key: "KeyI", command: "italic" },
  { key: "KeyX", shift: true, command: "strike" },
  { key: "KeyC", shift: true, alt: true, command: "codeBlock" },
  { key: "KeyC", shift: true, command: "code" },
  { key: "Digit7", shift: true, command: "ordered" },
  { key: "Digit8", shift: true, command: "bullet" },
  { key: "Digit9", shift: true, command: "quote" },
];

export const formatShortcut = (
  event: KeyLike,
  mac: boolean
): FormatCommand | null => {
  const mod = mac ? event.metaKey : event.ctrlKey;
  if (!mod) {
    return null;
  }
  return (
    SHORTCUTS.find(
      (shortcut) =>
        shortcut.key === event.code &&
        (shortcut.shift ?? false) === event.shiftKey &&
        (shortcut.alt ?? false) === event.altKey
    )?.command ?? null
  );
};

const EXEC: Partial<Record<FormatCommand, string>> = {
  bold: "bold",
  italic: "italic",
  strike: "strikeThrough",
  underline: "underline",
  bullet: "insertUnorderedList",
  ordered: "insertOrderedList",
};

const BLOCK: Partial<Record<FormatCommand, "blockquote" | "pre">> = {
  quote: "blockquote",
  codeBlock: "pre",
};

const exec = (doc: Document, command: string, value?: string) =>
  doc.execCommand(command, false, value);

const unwrap = (element: Element) => {
  element.replaceWith(...element.childNodes);
};

const EDITABLE = '[contenteditable="true"]';

export const dropInsertedStyles = (root: Element) => {
  for (const element of root.querySelectorAll("[style]")) {
    element.removeAttribute("style");
    if (element.tagName === "SPAN" && element.attributes.length === 0) {
      unwrap(element);
    }
  }
};

const insertHtml = (doc: Document, html: string) => {
  exec(doc, "insertHTML", html);
  const anchor = doc.getSelection()?.anchorNode ?? null;
  const root = (
    anchor instanceof Element ? anchor : anchor?.parentElement
  )?.closest(EDITABLE);
  if (root) {
    dropInsertedStyles(root);
  }
};

const toggleInlineCode = (root: Element, selection: Selection) => {
  const doc = root.ownerDocument;
  const existing = enclosing(root, selection.anchorNode, INLINE_CODE_TAG);
  if (existing !== null) {
    unwrap(existing);
    return;
  }
  if (selection.rangeCount === 0) {
    return;
  }
  const range = selection.getRangeAt(0);
  const code = doc.createElement("code");
  if (range.collapsed) {
    code.textContent = ZERO_WIDTH_SPACE;
    range.insertNode(code);
    range.setStart(code.firstChild ?? code, 1);
  } else {
    code.append(range.extractContents());
    range.insertNode(code);
    range.selectNodeContents(code);
  }
  selection.removeAllRanges();
  selection.addRange(range);
};

const TRAILING_NEWLINE = /\n$/;

const unwrapCodeBlock = (pre: Element, selection: Selection) => {
  const doc = pre.ownerDocument;
  const lines = (pre.textContent ?? "")
    .replaceAll(ZERO_WIDTH_SPACE, "")
    .replace(TRAILING_NEWLINE, "")
    .split("\n")
    .map((text) => {
      const line = doc.createElement("div");
      line.append(text === "" ? doc.createElement("br") : text);
      return line;
    });
  pre.replaceWith(...lines);
  selection.collapse(lines[0] ?? null, 0);
};

export const runFormat = (
  root: Element,
  command: FormatCommand,
  formats: Formats,
  url?: string
) => {
  const doc = root.ownerDocument;
  const selection = doc.getSelection();
  if (selection === null) {
    return;
  }
  if (command === "indent" || command === "outdent") {
    shiftListItems(root, selection, command);
    return;
  }
  const native = EXEC[command];
  if (native !== undefined) {
    exec(doc, native);
    return;
  }
  const pre = enclosing(root, selection.anchorNode, CODE_BLOCK_TAG);
  if (command === "codeBlock" && pre !== null) {
    unwrapCodeBlock(pre, selection);
    return;
  }
  const block = BLOCK[command];
  if (block !== undefined) {
    exec(doc, "formatBlock", formats.active.has(command) ? "div" : block);
    return;
  }
  if (command === "code") {
    toggleInlineCode(root, selection);
    return;
  }
  if (formats.active.has("link")) {
    exec(doc, "unlink");
    return;
  }
  if (url === undefined || url === "") {
    return;
  }
  if (selection.isCollapsed) {
    insertLink(doc, url, url);
    return;
  }
  exec(doc, "createLink", url);
};

export const insertLink = (doc: Document, url: string, text: string) => {
  const link = doc.createElement("a");
  link.setAttribute("href", url);
  link.textContent = text === "" ? url : text;
  insertHtml(doc, `${link.outerHTML}${ZERO_WIDTH_SPACE}`);
};

export const convertLine = (root: Element, kind: BlockKind) => {
  const doc = root.ownerDocument;
  switch (kind) {
    case "bullet":
      exec(doc, "insertUnorderedList");
      return;
    case "ordered":
      exec(doc, "insertOrderedList");
      return;
    case "quote":
      exec(doc, "formatBlock", "blockquote");
      return;
    default:
      exec(doc, "formatBlock", "pre");
  }
};

const isBlankItem = (item: Element | null) =>
  item !== null &&
  (item.textContent ?? "").replaceAll(ZERO_WIDTH_SPACE, "") === "" &&
  item.querySelector(`[${TOKEN_ATTRIBUTE}]`) === null;

export const insertNewline = (root: Element) => {
  const doc = root.ownerDocument;
  const selection = doc.getSelection();
  const anchor = selection?.anchorNode ?? null;
  if (enclosing(root, anchor, CODE_BLOCK_TAG) !== null) {
    exec(doc, "insertLineBreak");
  } else if (
    selection !== null &&
    isBlankItem(enclosing(root, anchor, LIST_ITEM_TAG))
  ) {
    shiftListItems(root, selection, "outdent");
  } else {
    exec(doc, "insertParagraph");
  }
};

export const exitCodeBlock = (root: Element, selection: Selection) => {
  const doc = root.ownerDocument;
  const line = doc.createElement("div");
  line.append(doc.createElement("br"));
  root.append(line);
  selection.collapse(line, 0);
};

export const insertPlainText = (doc: Document, text: string) =>
  exec(doc, "insertText", text);

export const insertCodeText = (doc: Document, text: string) =>
  insertHtml(doc, escapeHtml(text));

export const insertElement = (doc: Document, element: Element) =>
  insertHtml(doc, `${element.outerHTML}${ZERO_WIDTH_SPACE}`);

const resumeIn = (last: ChildNode | null, holder: Element): Element => {
  if (last === null || last.nodeName === "PRE" || !(last instanceof Element)) {
    return holder;
  }
  const item = last.lastElementChild;
  return (last.nodeName === "UL" || last.nodeName === "OL") && item !== null
    ? resumeIn(item, holder)
    : last;
};

export const insertFragment = (doc: Document, fragment: DocumentFragment) => {
  const holder = doc.createElement("div");
  const last = fragment.lastChild;
  holder.append(fragment);
  resumeIn(last, holder).append(doc.createTextNode(ZERO_WIDTH_SPACE));
  insertHtml(doc, holder.innerHTML);
};

export const CODE_LANGUAGES = [
  { label: "Plain text", value: null },
  { label: "TypeScript", value: "typescript" },
  { label: "JavaScript", value: "javascript" },
  { label: "Python", value: "python" },
  { label: "Go", value: "go" },
  { label: "SQL", value: "sql" },
  { label: "Shell", value: "shell" },
  { label: "JSON", value: "json" },
] as const;
