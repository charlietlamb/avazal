import { plainSpaces } from "@/chat/composer/editor/chars";

const BULK_ELEMENTS = 500;

const collapseAtEnd = (root: HTMLElement) =>
  root.ownerDocument.getSelection()?.collapse(root, root.childNodes.length);

const isDelete = (inputType: string) =>
  inputType.startsWith("delete") && inputType !== "deleteByDrag";

const isBlank = (root: HTMLElement) =>
  plainSpaces(root.textContent ?? "").trim() === "" &&
  root.querySelector("[data-token]") === null;

const selectsEverything = (root: HTMLElement, selection: Selection | null) => {
  if (
    selection === null ||
    selection.rangeCount === 0 ||
    selection.isCollapsed
  ) {
    return false;
  }
  const range = selection.getRangeAt(0);
  return (
    root.contains(range.commonAncestorContainer) &&
    range.toString().length === (root.textContent ?? "").length
  );
};

export const bulkDeleter = () => {
  let removed: DocumentFragment | null = null;
  return (root: HTMLElement, event: InputEvent): boolean => {
    if (event.inputType === "historyUndo") {
      const restored = removed;
      removed = null;
      if (restored === null || !isBlank(root)) {
        return false;
      }
      event.preventDefault();
      root.replaceChildren(restored);
      collapseAtEnd(root);
      return true;
    }
    removed = null;
    if (
      !isDelete(event.inputType) ||
      root.getElementsByTagName("*").length < BULK_ELEMENTS ||
      !selectsEverything(root, root.ownerDocument.getSelection())
    ) {
      return false;
    }
    event.preventDefault();
    const range = root.ownerDocument.createRange();
    range.selectNodeContents(root);
    removed = range.extractContents();
    collapseAtEnd(root);
    return true;
  };
};
