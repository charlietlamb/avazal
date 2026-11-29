import { Schema } from "effect";
import { EmojiName } from "../slack/ids";
import { OwedCounts, OwedItem } from "./owed";
import { TrackingView } from "./tracking";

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
});
export type ReactionSignal = typeof ReactionSignal.Type;

export const ReactionSignals = Schema.Record({
  key: ReactionSignalEvent,
  value: ReactionSignal,
});
export type ReactionSignals = typeof ReactionSignals.Type;

export const SetupStepId = Schema.Literal(
  "slack_connected",
  "app_installed",
  "first_owed_cleared",
  "first_claim",
  "notifications_reviewed"
);
export type SetupStepId = typeof SetupStepId.Type;

export const HomeSettings = Schema.Struct({
  reactionSignals: ReactionSignals,
  urgentDm: Schema.Boolean,
  agentDm: Schema.Boolean,
  defaultAgent: Schema.optional(Schema.String),
});
export type HomeSettings = typeof HomeSettings.Type;

export const HomeModel = Schema.Struct({
  counts: OwedCounts,
  yours: Schema.Array(OwedItem).pipe(Schema.maxItems(5)),
  customers: Schema.Array(OwedItem).pipe(Schema.maxItems(5)),
  inFlight: Schema.Array(TrackingView).pipe(Schema.maxItems(5)),
  setup: Schema.Struct({
    done: Schema.Int.pipe(Schema.between(0, 5)),
    steps: Schema.Array(
      Schema.Struct({ id: SetupStepId, done: Schema.Boolean })
    ),
  }),
  settings: HomeSettings,
  signedIn: Schema.Boolean,
});
export type HomeModel = typeof HomeModel.Type;
