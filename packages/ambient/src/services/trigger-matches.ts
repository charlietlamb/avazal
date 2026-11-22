import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { Context, type Effect } from "effect";

export interface TriggerMatch {
  readonly conversationId: ConversationId;
  readonly messageId: ExternalId;
  readonly threadId?: ExternalId;
  readonly trigger: Trigger;
}

export interface TriggerMatchesShape {
  readonly onMatch: (input: TriggerMatch) => Effect.Effect<void>;
}

export class TriggerMatches extends Context.Tag(
  "@avazal/ambient/TriggerMatches"
)<TriggerMatches, TriggerMatchesShape>() {}
