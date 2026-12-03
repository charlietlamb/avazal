import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { Context, type Effect } from "effect";

export interface ReactionArrival {
  readonly conversationId: ConversationId;
  readonly memberId: ExternalId;
  readonly messageId: ExternalId;
  readonly organizationId: string;
}

export class ReactionArrivals extends Context.Tag(
  "@avazal/chat/ReactionArrivals"
)<
  ReactionArrivals,
  {
    readonly reacted: (
      arrivals: readonly ReactionArrival[]
    ) => Effect.Effect<void>;
  }
>() {}
