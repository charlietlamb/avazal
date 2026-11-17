import { ZERO_WIDTH_SPACE } from "@/chat/composer/editor/chars";
import { enclosing, type Formats } from "@/chat/composer/editor/editor-dom";
import { expandListIndents } from "@/chat/composer/editor/editor-list-indent";
import type { BlockKind } from "@/chat/composer/rich-text/markup";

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

const toggleInlineCode = (root: Element, selection: Selection) => {
  const doc = root.ownerDocument;
  const existing = enclosing(root, selection.anchorNode, ["CODE"]);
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
    expandListIndents(root, selection);
    exec(doc, command);
    return;
  }
  const native = EXEC[command];
  if (native !== undefined) {
    exec(doc, native);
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
  exec(doc, "insertHTML", `${link.outerHTML}${ZERO_WIDTH_SPACE}`);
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

export const insertPlainText = (doc: Document, text: string) =>
  exec(doc, "insertText", text);

export const insertElement = (doc: Document, element: Element) =>
  exec(doc, "insertHTML", `${element.outerHTML}${ZERO_WIDTH_SPACE}`);

const resumeIn = (last: ChildNode | null, holder: Element): Element => {
  if (last === null || last.nodeName === "PRE" || !(last instanceof Element)) {
    return holder;
  }
  return last.nodeName === "UL" || last.nodeName === "OL"
    ? (last.lastElementChild ?? last)
    : last;
};

export const insertFragment = (doc: Document, fragment: DocumentFragment) => {
  const holder = doc.createElement("div");
  const last = fragment.lastChild;
  holder.append(fragment);
  resumeIn(last, holder).append(doc.createTextNode(ZERO_WIDTH_SPACE));
  exec(doc, "insertHTML", holder.innerHTML);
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
