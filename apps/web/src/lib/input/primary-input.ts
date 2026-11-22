const PRIMARY_INPUT = "[data-primary-input]";

const isTextArea = (input: HTMLElement): input is HTMLTextAreaElement =>
  input.tagName === "TEXTAREA";

const isVisible = (element: HTMLElement) => element.getClientRects().length > 0;

const hasSelectedText = (input: HTMLElement) => {
  if (isTextArea(input)) {
    return input.selectionStart !== input.selectionEnd;
  }
  const selection = input.ownerDocument.getSelection();
  return selection !== null && !selection.isCollapsed;
};

const formatsText = (input: HTMLElement) => input.contentEditable === "true";

const placeCaretAtEnd = (input: HTMLElement) => {
  if (isTextArea(input)) {
    input.setSelectionRange(input.value.length, input.value.length);
    return;
  }
  const selection = input.ownerDocument.getSelection();
  selection?.selectAllChildren(input);
  selection?.collapseToEnd();
};

const lastVisibleIn = (root: ParentNode) =>
  [...root.querySelectorAll<HTMLElement>(PRIMARY_INPUT)]
    .filter(isVisible)
    .at(-1);

export const togglePrimaryInput = (
  document: Document,
  preferred: ParentNode = document
) => {
  const active = document.activeElement as HTMLElement | null;
  if (active?.matches(PRIMARY_INPUT)) {
    if (formatsText(active) && hasSelectedText(active)) {
      return false;
    }
    active.blur();
    return true;
  }
  if (active !== null && formatsText(active)) {
    return false;
  }
  return focusPrimaryInput(document, preferred);
};

export const focusPrimaryInput = (
  document: Document,
  preferred: ParentNode = document
) => {
  const input = lastVisibleIn(preferred) ?? lastVisibleIn(document);
  if (input === undefined) {
    return false;
  }
  input.focus();
  placeCaretAtEnd(input);
  return true;
};
