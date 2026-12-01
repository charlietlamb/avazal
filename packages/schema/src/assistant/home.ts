import { Schema } from "effect";
import { EmojiName } from "../slack/ids";

export const ReactionSignalEvent = Schema.Literal(
  "claimed",
  "working",
  "shipped",
  "failed",
  "watching"
);
export type ReactionSignalEvent = typeof ReactionSignalEvent.Type;

export const ReactionSignal = Schema.Struct({
  enabled: Schema.Boolean,
  emoji: EmojiName,
  as: Schema.Literal("user", "bot"),
  sharedChannels: Schema.Boolean,
}).annotations({ identifier: "ReactionSignal" });
export type ReactionSignal = typeof ReactionSignal.Type;

export const ReactionSignals = Schema.Record({
  key: ReactionSignalEvent,
  value: ReactionSignal,
});
export type ReactionSignals = typeof ReactionSignals.Type;
