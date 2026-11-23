import type { ExternalId } from "@avazal/schema/chat/ids";

export const cellKey = (itemId: ExternalId | string, fieldId: string) =>
  `${itemId}:${fieldId}`;

export const focusCell = (
  itemId: ExternalId | string,
  fieldId: string,
  scope: ParentNode = document.activeElement?.closest("table") ?? document
) => {
  const key = cellKey(itemId, fieldId);
  const cellAt = () =>
    scope.querySelector<HTMLElement>(`[data-cell="${CSS.escape(key)}"]`);
  const cell = cellAt();
  if (cell === null) {
    if (scope instanceof HTMLTableElement) {
      scope.dispatchEvent(
        new CustomEvent("todo-reveal-row", { detail: itemId })
      );
      scope
        .querySelector<HTMLElement>(`tr[data-row="${CSS.escape(itemId)}"]`)
        ?.scrollIntoView({ block: "nearest" });
    }
    requestAnimationFrame(() => cellAt()?.focus());
  } else {
    cell.focus();
  }
};
