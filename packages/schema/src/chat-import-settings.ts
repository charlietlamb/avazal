import { Schema } from "effect";
import { ImportMode } from "./chat";
import { ConversationId } from "./chat-ids";

export const ChannelHistory = Schema.Literal(
  "waiting",
  "importing",
  "complete"
);
export type ChannelHistory = typeof ChannelHistory.Type;

export const ChannelImport = Schema.Struct({
  conversationId: ConversationId,
  enabled: Schema.Boolean,
  joined: Schema.Boolean,
  history: ChannelHistory,
  messages: Schema.NonNegativeInt,
});
export type ChannelImport = typeof ChannelImport.Type;

export const ImportSettings = Schema.Struct({
  mode: ImportMode,
  conversations: Schema.Array(ChannelImport),
});
export type ImportSettings = typeof ImportSettings.Type;

export const SetImportMode = Schema.Struct({ mode: ImportMode });

export const SetChannelImport = Schema.Struct({ enabled: Schema.Boolean });
