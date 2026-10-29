import type { EditorView } from "@milkdown/kit/prose/view";
import type { EditorSelection } from "@/documents/editor-selection-toolbar";

export const readEditorSelection = (
  view: EditorView
): EditorSelection | null => {
  const { from, to, empty, $from } = view.state.selection;
  const rect = view.dom.closest("[data-rich-editor]")?.getBoundingClientRect();
  if (empty || rect === undefined) {
    return null;
  }
  const start = view.coordsAtPos(from);
  const active = (name: string) => {
    const mark = view.state.schema.marks[name];
    return mark !== undefined && view.state.doc.rangeHasMark(from, to, mark);
  };
  return {
    x: Math.max(0, Math.min(start.left - rect.left, rect.width - 220)),
    y:
      start.top - rect.top < 40
        ? start.bottom - rect.top + 8
        : start.top - rect.top - 40,
    heading:
      $from.parent.type.name === "heading"
        ? String($from.parent.attrs.level)
        : "text",
    bold: active("strong"),
    italic: active("emphasis"),
    code: active("inlineCode"),
  };
};
