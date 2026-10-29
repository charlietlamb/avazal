import {
  joinBackward,
  setBlockType,
  splitBlock,
  toggleMark,
} from "@milkdown/kit/prose/commands";
import { splitListItem } from "@milkdown/kit/prose/schema-list";
import { liftTarget } from "@milkdown/kit/prose/transform";
import type { EditorView } from "@milkdown/kit/prose/view";

export function editorKeyDown(view: EditorView, event: KeyboardEvent) {
  if (event.isComposing) {
    return false;
  }
  const { state, dispatch } = view;
  const { $from, empty } = state.selection;
  if (
    (event.metaKey || event.ctrlKey) &&
    event.shiftKey &&
    event.key.toLowerCase() === "s"
  ) {
    const strike = state.schema.marks.strike_through;
    return strike !== undefined && toggleMark(strike)(state, dispatch);
  }
  if (
    (event.metaKey || event.ctrlKey) &&
    !event.shiftKey &&
    event.key.toLowerCase() === "e"
  ) {
    const code = state.schema.marks.inlineCode;
    return code !== undefined && toggleMark(code)(state, dispatch);
  }
  if (event.altKey && event.key === "F10") {
    view.dom
      .closest("[data-rich-editor]")
      ?.querySelector<HTMLElement>("[aria-label='Text style']")
      ?.focus();
    return true;
  }
  if (event.metaKey || event.ctrlKey || event.altKey) {
    return false;
  }
  if (event.key === "Enter") {
    return editorEnter(view, event.shiftKey);
  }
  if (
    event.key === "Backspace" &&
    empty &&
    $from.parent.type.name === "heading" &&
    $from.parent.content.size === 0
  ) {
    const paragraph = state.schema.nodes.paragraph;
    return (
      joinBackward(state, dispatch, view) ||
      (paragraph !== undefined && setBlockType(paragraph)(state, dispatch))
    );
  }
  return false;
}

function editorEnter(view: EditorView, shiftKey: boolean) {
  const { state, dispatch } = view;
  const { $from } = state.selection;
  if (shiftKey && !$from.parent.type.spec.code) {
    const hardbreak = state.schema.nodes.hardbreak;
    if (!hardbreak) {
      return false;
    }
    dispatch(
      state.tr.replaceSelectionWith(hardbreak.create()).scrollIntoView()
    );
    return true;
  }
  if (!shiftKey && $from.depth > 1) {
    const item = $from.node(-1);
    if (
      item.type.name === "list_item" &&
      typeof item.attrs.checked === "boolean" &&
      $from.parent.content.size > 0
    ) {
      return splitListItem(item.type, { ...item.attrs, checked: false })(
        state,
        dispatch
      );
    }
  }
  if (
    !shiftKey &&
    $from.depth > 1 &&
    $from.node(-1).type.name === "blockquote" &&
    $from.parent.content.size > 0
  ) {
    return splitBlock(state, (tr) => {
      const range = tr.selection.$from.blockRange();
      const target = range && liftTarget(range);
      if (range && target !== null) {
        tr.lift(range, target);
      }
      dispatch(tr.scrollIntoView());
    });
  }
  return false;
}
