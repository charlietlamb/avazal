import type { EditorView } from "@milkdown/kit/prose/view";
import { isCurrentTrigger } from "@/chat/composer/mentions/autocomplete";
import type { PickedObject } from "@/objects/object-picker";

export const textBeforeCaret = (view: EditorView): string | null => {
  const { $from, empty } = view.state.selection;
  return empty && view.hasFocus()
    ? $from.parent.textBetween(0, $from.parentOffset, undefined, "￼")
    : null;
};

export const caretAnchor = (view: EditorView) => ({
  getBoundingClientRect: () => {
    const { left, top, bottom } = view.coordsAtPos(view.state.selection.from);
    return new DOMRect(left, top, 0, bottom - top);
  },
});

export const insertObjectLink = (view: EditorView, picked: PickedObject) => {
  if (!isCurrentTrigger(textBeforeCaret(view), picked.match)) {
    return;
  }
  const { from } = view.state.selection;
  const { schema } = view.state;
  const link = schema.marks.link?.create({ href: picked.summary.url });
  if (link === undefined) {
    return;
  }
  view.focus();
  view.dispatch(
    view.state.tr.replaceWith(from - picked.match.query.length - 1, from, [
      schema.text(picked.label, [link]),
      schema.text(" "),
    ])
  );
};
