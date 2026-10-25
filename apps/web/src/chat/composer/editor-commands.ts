import { ZERO_WIDTH_SPACE } from "@/chat/composer/chars";
import { enclosing, type Formats } from "@/chat/composer/editor-dom";

export type FormatCommand =
  | "bold"
  | "italic"
  | "strike"
  | "underline"
  | "code"
  | "link"
  | "bullet"
  | "ordered"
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
  { key: "KeyB", command: "bold" },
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
    const link = doc.createElement("a");
    link.setAttribute("href", url);
    link.textContent = url;
    exec(doc, "insertHTML", link.outerHTML);
    return;
  }
  exec(doc, "createLink", url);
};

export const setCodeLanguage = (
  root: Element,
  at: Node | null,
  language: string | null
) => {
  const pre = enclosing(root, at, ["PRE"]);
  if (pre === null) {
    return;
  }
  if (language === null) {
    pre.removeAttribute("data-language");
    return;
  }
  pre.setAttribute("data-language", language);
};

export const convertLine = (
  root: Element,
  kind: "bullet" | "ordered" | "quote" | "code"
) => {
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

export const isUrl = (text: string) => {
  try {
    const url = new URL(text.trim());
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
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

export const languageLabel = (value: string | null) =>
  CODE_LANGUAGES.find((language) => language.value === value)?.label ??
  value ??
  "Plain text";
