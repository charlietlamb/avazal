import type { IncomingMessage } from "@avazal/chat/domain/changes";
import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat/ids";
import { Context, type Effect } from "effect";

export interface HeardMessage {
  readonly conversationId: ConversationId;
  readonly message: IncomingMessage;
  readonly organizationId: string;
  readonly workspaceId: ChatWorkspaceId;
}

export class AppReplies extends Context.Tag("@avazal/chat-sync/AppReplies")<
  AppReplies,
  { readonly seen: (reply: HeardMessage) => Effect.Effect<void> }
>() {}
