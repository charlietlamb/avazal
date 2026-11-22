import type { IncomingMessage } from "@avazal/chat/domain/changes";
import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat/ids";
import { Context, type Effect } from "effect";

export interface LiveMessage {
  readonly conversationId: ConversationId;
  readonly message: IncomingMessage;
  readonly organizationId: string;
  readonly workspaceId: ChatWorkspaceId;
}

export const isArrival = (message: IncomingMessage) =>
  message.editedAt === null && message.kind !== "system";

export class MessageArrivals extends Context.Tag(
  "@avazal/chat-sync/MessageArrivals"
)<
  MessageArrivals,
  { readonly arrived: (arrival: LiveMessage) => Effect.Effect<void> }
>() {}
