import type { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { recordEmoji } from "@/chat/frequent-emoji";
import type { MessageActions } from "@/chat/message-mutations";
import { reactedWith } from "@/chat/who-reacted";

export const addReaction = (
  api: MessageActions,
  message: ChatMessage,
  name: string,
  me: ExternalId | null
) => {
  recordEmoji(name);
  if (!reactedWith(message.reactions, name, me)) {
    api.react(message, name, true);
  }
};
