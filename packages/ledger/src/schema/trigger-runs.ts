import { Schema } from "effect";
import { EventId, FireId, TriggerId, WorkId } from "./ids";
import { LedgerWhen } from "./trigger";
import { WorkHeadline } from "./work";

export const PAST_MATCH_DAYS = 14;
export const MAX_PAST_MATCHES = 50;
export const MAX_RUNS = 100;

export const ChainRef = Schema.Struct({
  id: WorkId,
  key: WorkHeadline.fields.key,
  title: WorkHeadline.fields.title,
});
export type ChainRef = typeof ChainRef.Type;

export const PastMatch = Schema.Struct({
  chain: ChainRef,
  eventId: EventId,
  at: Schema.DateTimeUtc,
}).annotations({ identifier: "PastMatch" });

export const TriggerPreviewInput = Schema.Struct({ when: LedgerWhen });

export const PastMatches = Schema.Struct({
  items: Schema.Array(PastMatch).pipe(Schema.maxItems(MAX_PAST_MATCHES)),
});
export type PastMatches = typeof PastMatches.Type;

export const RunStatus = Schema.Literal(
  "pending",
  "sent",
  "not_sent",
  "unknown"
);
export type RunStatus = typeof RunStatus.Type;

export const RunDestination = Schema.Union(
  Schema.TaggedStruct("Me", {}),
  Schema.TaggedStruct("InAvazal", {}),
  Schema.TaggedStruct("Channel", { id: Schema.String, name: Schema.String })
).annotations({
  identifier: "TriggerRunDestination",
  description:
    "Where the run sends: a DM to the trigger's owner, or a post in a Slack channel.",
});
export type RunDestination = typeof RunDestination.Type;

export const Run = Schema.Struct({
  id: FireId,
  triggerId: TriggerId,
  chain: Schema.NullOr(ChainRef),
  eventLabel: Schema.optional(Schema.String),
  sourceUrl: Schema.optional(Schema.String),
  destination: RunDestination,
  status: RunStatus,
  reason: Schema.NullOr(Schema.String),
  at: Schema.DateTimeUtc,
  settledAt: Schema.NullOr(Schema.DateTimeUtc),
}).annotations({
  identifier: "TriggerRun",
  description:
    "One fire of a trigger for a source event and destination. A run without a chain can include an event label and a link to its source. `reason` says why a run was not sent: `no_slack_connection` (connect Slack to get trigger DMs), `slack_bot_not_connected` or `slack_reinstall_needed` (reconnect the Avazal bot), `slack_not_in_channel` (the bot couldn't join the channel, invite it), `slack_source_private` (the source message was in a private or externally shared channel, so it is never reposted in another channel), `slack_channel_unavailable` (the channel is archived, deleted or shared outside the workspace), `destination_removed` (the note no longer mentions it), `trigger_off`, or `slack:<error>`. An `unknown` run may have reached Slack, so it can't be retried.",
});
export type Run = typeof Run.Type;

export const RunsQuery = Schema.Struct({
  triggerId: Schema.optional(TriggerId),
});
export type RunsQuery = typeof RunsQuery.Type;

export const Runs = Schema.Struct({
  items: Schema.Array(Run).pipe(Schema.maxItems(MAX_RUNS)),
});

export const RunRef = Schema.Struct({ id: FireId });
