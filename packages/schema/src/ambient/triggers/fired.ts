import { Schema } from "effect";
import { ConversationId, ExternalId } from "../../chat/ids";

export const Fired = Schema.Union(
  Schema.TaggedStruct("Matched", {
    conversationId: ConversationId,
    messageId: ExternalId,
    threadId: Schema.optional(ExternalId),
  }),
  Schema.TaggedStruct("Due", { slot: Schema.Date })
);
export type Fired = typeof Fired.Type;

export const AdmitRefusal = Schema.Union(
  Schema.TaggedStruct("Gone", {}),
  Schema.TaggedStruct("Off", {}),
  Schema.TaggedStruct("NoOwner", {}),
  Schema.TaggedStruct("NotAdmin", {}),
  Schema.TaggedStruct("Unreadable", {}),
  Schema.TaggedStruct("BeforeEnabled", {}),
  Schema.TaggedStruct("FeatureOff", {}),
  Schema.TaggedStruct("KeyBroken", {})
);
export type AdmitRefusal = typeof AdmitRefusal.Type;
