import { Schema } from "effect";
import { TriggerId } from "../ambient/triggers/trigger-id";
import { ChatWorkspaceId, ExternalId } from "../chat/ids";
import { MessageBlocks } from "./blocks";

export const BotMessage = Schema.Struct({
  text: Schema.String,
  blocks: MessageBlocks,
});
export type BotMessage = typeof BotMessage.Type;

export const BotTarget = Schema.Struct({
  workspaceId: ChatWorkspaceId,
  userExternalId: ExternalId,
});
export type BotTarget = typeof BotTarget.Type;

export const DmRef = Schema.Struct({
  workspaceId: ChatWorkspaceId,
  channel: Schema.String,
  ts: Schema.String,
});
export type DmRef = typeof DmRef.Type;

export const TurnOnCard = Schema.Struct({
  agentName: Schema.String,
  issue: Schema.optional(
    Schema.Struct({ key: Schema.String, url: Schema.String })
  ),
  trigger: Schema.Struct({
    id: TriggerId,
    name: Schema.String,
    sentence: Schema.String,
  }),
});
export type TurnOnCard = typeof TurnOnCard.Type;
