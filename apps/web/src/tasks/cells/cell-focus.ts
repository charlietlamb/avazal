import type { ExternalId } from "@avazal/schema/chat/ids";
import { revealRow } from "@/tasks/cells/live-rows";

export const cellKey = (itemId: ExternalId | string, fieldId: string) =>
  `${itemId}:${fieldId}`;

const cellAt = (key: string) =>
  document.querySelector<HTMLElement>(`[data-cell="${CSS.escape(key)}"]`);

/* Cells already on screen take focus at once so fast key presses chain; new ones wait a frame to render. */
export const focusCell = (itemId: ExternalId | string, fieldId: string) => {
  const key = cellKey(itemId, fieldId);
  const cell = cellAt(key);
  if (cell === null) {
    revealRow(String(itemId));
    requestAnimationFrame(() => cellAt(key)?.focus());
  } else {
    cell.focus();
  }
};
