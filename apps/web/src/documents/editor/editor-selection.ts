import type { EditorView } from "@milkdown/kit/prose/view";
import {
  type EditorSelection,
  TOOLBAR_OFFSET,
  TOOLBAR_WIDTH,
} from "@/documents/editor/editor-selection-toolbar";

export const readEditorSelection = (
  view: EditorView
): EditorSelection | null => {
  const { from, to, empty, $from } = view.state.selection;
  const rect = view.dom.closest("[data-rich-editor]")?.getBoundingClientRect();
  if (empty || rect === undefined) {
    return null;
  }
  let containsCode = false;
  view.state.doc.nodesBetween(from, to, (node) => {
    if (node.type.spec.code) {
      containsCode = true;
    }
  });
  if (containsCode) {
    return null;
  }
  const start = view.coordsAtPos(Math.max(1, from));
  const block = $from.parent.isTextblock
    ? $from.parent
    : view.state.doc.nodeAt(from);
  const active = (name: string) => {
    const mark = view.state.schema.marks[name];
    return mark !== undefined && view.state.doc.rangeHasMark(from, to, mark);
  };
  return {
    x: Math.max(
      0,
      Math.min(start.left - rect.left, rect.width - TOOLBAR_WIDTH)
    ),
    y:
      start.top - rect.top < TOOLBAR_OFFSET
        ? start.bottom - rect.top + 8
        : start.top - rect.top - TOOLBAR_OFFSET,
    heading:
      block?.type.name === "heading" ? String(block.attrs.level) : "text",
    bold: active("strong"),
    italic: active("emphasis"),
    code: active("inlineCode"),
    strike: active("strike_through"),
  };
};
