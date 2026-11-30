import { Schema } from "effect";
import { AgentPick } from "../agents/runs/run";
import { DefaultAgent } from "../chat/messages/saved";
import { OwedCounts, OwedItem } from "./owed";
import { ReactionTriggers } from "./reactions";
import { TrackingView } from "./tracking";

export const SetupStepId = Schema.Literal(
  "slack_connected",
  "app_installed",
  "first_owed_cleared",
  "first_claim",
  "notifications_reviewed"
);
export type SetupStepId = typeof SetupStepId.Type;

export const SetupStep = Schema.Struct({
  id: SetupStepId,
  done: Schema.Boolean,
});
export type SetupStep = typeof SetupStep.Type;

export const HomeAgent = Schema.Struct({
  name: Schema.String,
  pick: AgentPick,
});
export type HomeAgent = typeof HomeAgent.Type;

export const HomeSettings = Schema.Struct({
  reactionTriggers: ReactionTriggers,
  urgentDm: Schema.Boolean,
  agentDm: Schema.Boolean,
  defaultAgent: Schema.NullOr(DefaultAgent),
  agents: Schema.Array(HomeAgent).pipe(Schema.maxItems(99)),
});
export type HomeSettings = typeof HomeSettings.Type;

export const HomeAsk = OwedItem.pick(
  "ref",
  "conversationName",
  "conversationKind",
  "permalink",
  "author",
  "preview"
);
export type HomeAsk = typeof HomeAsk.Type;

export const InFlightAsk = Schema.Struct({
  tracking: TrackingView,
  ask: HomeAsk,
  shippedAt: Schema.optional(Schema.DateTimeUtc),
});
export type InFlightAsk = typeof InFlightAsk.Type;

export const HomeModel = Schema.Struct({
  workspaceName: Schema.String,
  updatedAt: Schema.DateTimeUtc,
  counts: OwedCounts,
  yours: Schema.Array(OwedItem).pipe(Schema.maxItems(5)),
  customers: Schema.Array(OwedItem).pipe(Schema.maxItems(5)),
  inFlight: Schema.Array(InFlightAsk).pipe(Schema.maxItems(5)),
  setup: Schema.Array(SetupStep).pipe(Schema.itemsCount(5)),
  settings: HomeSettings,
});
export type HomeModel = typeof HomeModel.Type;
