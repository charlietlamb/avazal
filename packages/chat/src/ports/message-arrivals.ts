import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { Context, type Effect } from "effect";

export interface MessageArrival {
  readonly conversationId: ConversationId;
  readonly editedAt?: number;
  readonly messageId: ExternalId;
  readonly organizationId: string;
}

export class MessageArrivals extends Context.Tag(
  "@avazal/chat/MessageArrivals"
)<
  MessageArrivals,
  {
    readonly arrived: (
      arrivals: readonly MessageArrival[]
    ) => Effect.Effect<void>;
  }
>() {}
