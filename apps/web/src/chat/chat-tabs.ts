import type { ConversationId } from "@avazal/schema/chat-ids";

export const neighbourOf = (
  tabs: readonly ConversationId[],
  id: ConversationId
): ConversationId | null => {
  const index = tabs.indexOf(id);
  return tabs[index + 1] ?? tabs[index - 1] ?? null;
};
