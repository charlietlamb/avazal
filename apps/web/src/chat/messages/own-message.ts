import type { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";

export const isOwnMessage = (message: ChatMessage, me: ExternalId | null) =>
  me !== null &&
  message.author._tag === "Member" &&
  message.author.memberId === me &&
  message.kind !== "system";
