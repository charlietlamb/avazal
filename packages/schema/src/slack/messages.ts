import { Schema } from "effect";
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
