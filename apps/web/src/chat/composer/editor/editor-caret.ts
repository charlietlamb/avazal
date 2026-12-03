import type { Dispatch } from "react";
import { ZERO_WIDTH_SPACE } from "@/chat/composer/editor/chars";
import type {
  Autocomplete,
  ComposerAction,
} from "@/chat/composer/editor/composer-state";
import { TOKEN_ATTRIBUTE } from "@/chat/composer/editor/composer-tokens";
import { convertLine } from "@/chat/composer/editor/editor-commands";
import {
  applyInlineShortcut,
  applyLinkShortcut,
  type Caret,
  caretIn,
  enclosing,
  outerInline,
  removeLeading,
  startsLine,
  startsMessage,
  textBefore,
} from "@/chat/composer/editor/editor-dom";
import { findTrigger } from "@/chat/composer/mentions/autocomplete";
import { markdownLink, typedLink } from "@/chat/composer/rich-text/links";
import { blockShortcut } from "@/chat/composer/rich-text/markup";
import { closingSpan } from "@/chat/composer/rich-text/markup-inline";
import { readRichText } from "@/chat/composer/rich-text/rich-text-read";

const INLINE_MARKERS = new Set(["*", "_", "~", "`"]);
const PLAIN_TAGS = new Set(["A", "CODE", "PRE"]);
const BLOCK_KEYS = new Set([" ", "`"]);
const ANY_EMOJI_QUERY = 0;

export const isEmpty = (root: HTMLElement) =>
  readRichText(root).blocks.length === 0;

export const detect = (
  root: HTMLElement,
  current: Autocomplete | null,
  dispatch: Dispatch<ComposerAction>
) => {
  const caret = caretIn(root, root.ownerDocument.getSelection());
  const match =
    caret === null
      ? null
      : findTrigger(
          textBefore(caret),
          current?.trigger === ":" ? ANY_EMOJI_QUERY : undefined
        );
  const misplacedCommand =
    match?.trigger === "/" &&
    (caret === null || !startsMessage(root, caret.node));
  dispatch({
    type: "autocomplete",
    match:
      caret === null || match === null || misplacedCommand
        ? null
        : {
            trigger: match.trigger,
            query: match.query,
            range: { node: caret.node, start: match.start, end: caret.offset },
          },
  });
};

const deepestLast = (node: Node): Node =>
  node.lastChild === null ? node : deepestLast(node.lastChild);

export const placeCaretAtEnd = (root: HTMLElement) => {
  const selection = root.ownerDocument.getSelection();
  const range = root.ownerDocument.createRange();
  const last = deepestLast(root);
  const chip = last.parentElement?.closest(`[${TOKEN_ATTRIBUTE}]`);
  const styled = outerInline(root, last);
  if (chip) {
    range.setStartAfter(chip);
  } else if (styled !== null) {
    const resume = root.ownerDocument.createTextNode(ZERO_WIDTH_SPACE);
    styled.after(resume);
    range.setStart(resume, resume.data.length);
  } else if (last.nodeType === Node.TEXT_NODE) {
    range.setStart(last, last.textContent?.length ?? 0);
  } else {
    range.selectNodeContents(last);
    range.collapse(false);
  }
  selection?.removeAllRanges();
  selection?.addRange(range);
};

const linkShortcut = (root: HTMLElement, caret: Caret, data: string) => {
  if (enclosing(root, caret.node, PLAIN_TAGS) !== null) {
    return null;
  }
  if (data === " ") {
    return typedLink(textBefore(caret));
  }
  return data === ")" ? markdownLink(textBefore(caret)) : null;
};

export const applyShortcuts = (root: HTMLElement, data: string) => {
  const selection = root.ownerDocument.getSelection();
  const caret = caretIn(root, selection);
  if (caret === null || selection === null) {
    return;
  }
  const block =
    BLOCK_KEYS.has(data) && startsLine(root, caret.node)
      ? blockShortcut(textBefore(caret))
      : null;
  if (block !== null) {
    removeLeading(caret.node, caret.offset);
    if (caret.node.data === "") {
      caret.node.data = ZERO_WIDTH_SPACE;
    }
    selection.collapse(caret.node, 0);
    convertLine(root, block);
    return;
  }
  const link = linkShortcut(root, caret, data);
  if (link !== null) {
    applyLinkShortcut(selection, caret, link);
    return;
  }
  const inline = INLINE_MARKERS.has(data)
    ? closingSpan(textBefore(caret))
    : null;
  if (inline !== null) {
    applyInlineShortcut(selection, caret, inline);
  }
};
