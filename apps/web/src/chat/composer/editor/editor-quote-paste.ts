import { insertFragment } from "@/chat/composer/editor/editor-commands";
import { quoteMarkerRange } from "@/chat/composer/editor/editor-dom";
import { parseMarkup } from "@/chat/composer/rich-text/markup";

export const quotePaste = (
  root: Element,
  selection: Selection,
  text: string
) => {
  const marker = quoteMarkerRange(root, selection);
  if (marker === null || !text.split("\n", 1)[0]?.trim()) {
    return null;
  }
  const markup = parseMarkup(text.startsWith(">") ? text : `>${text}`);
  const first = markup.blocks[0];
  return first?._tag === "Quote" && first.inlines.length > 0
    ? { marker, markup }
    : null;
};

export const quotePasteCaret = () => {
  const replacedMarkers = new WeakMap<Element, StaticRange>();
  let beforeUndo: readonly Element[] = [];

  return {
    insert(
      root: Element,
      selection: Selection,
      marker: Range,
      fragment: DocumentFragment
    ) {
      const existing = new Set(root.querySelectorAll("blockquote"));
      const replaced = new StaticRange(marker);
      selection.removeAllRanges();
      selection.addRange(marker);
      insertFragment(root.ownerDocument, fragment);
      const added = Array.from(root.querySelectorAll("blockquote")).find(
        (quote) => !existing.has(quote)
      );
      if (added !== undefined) {
        replacedMarkers.set(added, replaced);
      }
    },
    beforeUndo(root: Element) {
      beforeUndo = Array.from(root.querySelectorAll("blockquote")).filter(
        (quote) => replacedMarkers.has(quote)
      );
    },
    restore(root: Element) {
      const quotes = beforeUndo;
      beforeUndo = [];
      const selection = root.ownerDocument.getSelection();
      if (selection === null || selection.isCollapsed || quotes.length === 0) {
        return;
      }
      const range = selection.getRangeAt(0);
      const restored = quotes.some((quote) => {
        const marker = replacedMarkers.get(quote);
        return (
          marker !== undefined &&
          !root.contains(quote) &&
          marker.startContainer === range.startContainer &&
          marker.startOffset === range.startOffset &&
          marker.endContainer === range.endContainer &&
          marker.endOffset === range.endOffset
        );
      });
      if (restored) {
        selection.collapseToEnd();
      }
    },
  };
};
