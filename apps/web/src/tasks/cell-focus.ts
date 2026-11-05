import type { ExternalId } from "@avazal/schema/chat-ids";

export const cellKey = (itemId: ExternalId | string, fieldId: string) =>
  `${itemId}:${fieldId}`;

const cellAt = (key: string) =>
  document.querySelector<HTMLElement>(`[data-cell="${CSS.escape(key)}"]`);

export const focusCell = (itemId: ExternalId | string, fieldId: string) => {
  requestAnimationFrame(() => cellAt(cellKey(itemId, fieldId))?.focus());
};
