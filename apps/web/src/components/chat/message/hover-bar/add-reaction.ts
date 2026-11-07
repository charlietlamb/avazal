import type { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { recordEmoji } from "@/chat/emoji/frequent-emoji";
import { reactedWith } from "@/chat/emoji/who-reacted";
import type { MessageActions } from "@/chat/messages/message-mutations";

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
