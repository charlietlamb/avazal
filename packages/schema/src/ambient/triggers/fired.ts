import { GithubEvent } from "@avazal/triggers/schema/github-event";
import { Schema } from "effect";
import { Probability } from "../../ai/probability";
import { ConversationId, ExternalId, SlackMessageId } from "../../chat/ids";
import { TriggerSensitivity } from "../policy";
import { MatchedItem } from "./item-list";

export const FiredAt = Schema.Struct({
  sensitivity: TriggerSensitivity,
  typeP: Schema.NullOr(Probability),
  aboutP: Schema.NullOr(Probability),
  items: Schema.optional(Schema.Array(MatchedItem)),
});
export type FiredAt = typeof FiredAt.Type;

export const RunMatch = Schema.Struct({
  ...FiredAt.fields,
  drafted: Schema.Boolean,
});
export type RunMatch = typeof RunMatch.Type;

export const Fired = Schema.Union(
  Schema.TaggedStruct("Matched", {
    conversationId: ConversationId,
    messageId: SlackMessageId,
    threadId: Schema.optional(ExternalId),
    score: Schema.optional(FiredAt),
  }),
  Schema.TaggedStruct("Due", { slot: Schema.Date }),
  Schema.TaggedStruct("Github", { event: GithubEvent })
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
