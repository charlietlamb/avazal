import { AskAction } from "@avazal/schema/agents/runs/events";
import { MessageRef } from "@avazal/schema/ambient/classification";
import { ReceiptId } from "@avazal/schema/ambient/effects";
import { Fired } from "@avazal/schema/ambient/triggers/fired";
import { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { Member, OrganizationId, UserId } from "@avazal/schema/principal";
import { EmojiName } from "@avazal/schema/slack/ids";
import { Match, Schema } from "effect";

export const RefreshHome = Schema.TaggedStruct("RefreshHome", {
  userId: UserId,
});
export type RefreshHome = typeof RefreshHome.Type;

export const RunAssistantCall = Schema.TaggedStruct("RunAssistantCall", {
  actor: Member,
  action: AskAction,
});
export type RunAssistantCall = typeof RunAssistantCall.Type;

export const RunReaction = Schema.TaggedStruct("RunReaction", {
  userId: UserId,
  organizationId: OrganizationId,
  ref: MessageRef,
  emoji: EmojiName,
  added: Schema.Boolean,
  at: Schema.DateTimeUtc,
});
export type RunReaction = typeof RunReaction.Type;

export const DeliverNotice = Schema.TaggedStruct("DeliverNotice", {
  receiptId: ReceiptId,
});
export type DeliverNotice = typeof DeliverNotice.Type;

export const FireTrigger = Schema.TaggedStruct("FireTrigger", {
  triggerId: TriggerId,
  fired: Fired,
});
export type FireTrigger = typeof FireTrigger.Type;

export const TriggerTick = Schema.TaggedStruct("TriggerTick", {});
export type TriggerTick = typeof TriggerTick.Type;

export const AmbientJob = Schema.Union(
  RefreshHome,
  RunAssistantCall,
  RunReaction,
  DeliverNotice,
  FireTrigger,
  TriggerTick
);
export type AmbientJob = typeof AmbientJob.Type;

export const isAmbientJob = Schema.is(AmbientJob);

export const ambientGroupOf = Match.typeTags<AmbientJob>()({
  RefreshHome: ({ userId }) => `home:${userId}`,
  RunAssistantCall: ({ actor }) => `assistant:${actor.userId}`,
  RunReaction: ({ userId }) => `assistant:${userId}`,
  DeliverNotice: ({ receiptId }) => `notice:${receiptId}`,
  FireTrigger: ({ triggerId }) => `${triggerId}`,
  TriggerTick: () => "trigger-tick",
});
