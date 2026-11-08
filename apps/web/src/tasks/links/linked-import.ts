import type { Conversation } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { desktop } from "@/lib/desktop/desktop";

/* Inside the desktop app a message Avazal never imported is fetched through its Slack session; elsewhere this answers false. */
export const importLinkedMessage = (
  conversation: Conversation,
  messageId: ExternalId
): Promise<boolean> => {
  if (desktop === null) {
    return Promise.resolve(false);
  }
  return desktop
    .invoke("importSlackThread", {
      workspaceId: conversation.workspaceId,
      conversationId: conversation.externalId,
      rootId: messageId,
    })
    .then(
      () => true,
      () => false
    );
};
