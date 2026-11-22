import { Schema } from "effect";

export const DemoSender = Schema.Struct({
  name: Schema.String,
  email: Schema.String,
});
export type DemoSender = typeof DemoSender.Type;

export const DemoEmail = Schema.TaggedStruct("Email", {
  from: DemoSender,
  subject: Schema.String,
  text: Schema.String,
  labels: Schema.optional(Schema.Array(Schema.String)),
  headers: Schema.optional(
    Schema.Record({ key: Schema.String, value: Schema.String })
  ),
  draft: Schema.optional(Schema.String),
});

export const DemoMessage = Schema.TaggedStruct("Message", {
  channel: Schema.String,
  author: Schema.String,
  text: Schema.String,
  key: Schema.optional(Schema.String),
});

export const DemoReply = Schema.TaggedStruct("Reply", {
  channel: Schema.String,
  author: Schema.String,
  text: Schema.String,
  to: Schema.optional(Schema.String),
  key: Schema.optional(Schema.String),
});

export const DemoReaction = Schema.TaggedStruct("Reaction", {
  channel: Schema.String,
  author: Schema.String,
  emoji: Schema.String,
  to: Schema.optional(Schema.String),
});

export const DemoTyping = Schema.TaggedStruct("Typing", {
  channel: Schema.String,
  author: Schema.String,
  seconds: Schema.optional(Schema.Number),
});

export const DemoEdit = Schema.TaggedStruct("Edit", {
  channel: Schema.String,
  text: Schema.String,
  to: Schema.optional(Schema.String),
});

export const DemoMerge = Schema.TaggedStruct("Merge", {
  pull: Schema.Number,
  title: Schema.String,
});

export const DemoInvite = Schema.TaggedStruct("Invite", {
  from: DemoSender,
  title: Schema.String,
  description: Schema.String,
  inWorkdays: Schema.Number,
  at: Schema.String,
  minutes: Schema.Number,
});

export const DemoAgentRun = Schema.TaggedStruct("AgentRun", {
  title: Schema.String,
  prompt: Schema.String,
});

export const DemoEvent = Schema.Union(
  DemoEmail,
  DemoMessage,
  DemoReply,
  DemoReaction,
  DemoTyping,
  DemoEdit,
  DemoMerge,
  DemoInvite,
  DemoAgentRun
);
export type DemoEvent = typeof DemoEvent.Type;
export type DemoEventOf<Tag extends DemoEvent["_tag"]> = Extract<
  DemoEvent,
  { readonly _tag: Tag }
>;

export const DemoSurface = Schema.Literal(
  "Email",
  "Slack",
  "GitHub",
  "Calendar",
  "Agents"
);
export type DemoSurface = typeof DemoSurface.Type;

const SURFACES: Readonly<Record<DemoEvent["_tag"], DemoSurface>> = {
  Email: "Email",
  Message: "Slack",
  Reply: "Slack",
  Reaction: "Slack",
  Typing: "Slack",
  Edit: "Slack",
  Merge: "GitHub",
  Invite: "Calendar",
  AgentRun: "Agents",
};

export const surfaceOf = (event: DemoEvent): DemoSurface =>
  SURFACES[event._tag];

export interface DemoPreset {
  readonly event: DemoEvent;
  readonly label: string;
}

export interface DemoStep {
  readonly event: DemoEvent;
  readonly pauseMs?: number;
}

export interface DemoScenario {
  readonly label: string;
  readonly steps: readonly DemoStep[];
}

export const DemoPresetInfo = Schema.Struct({
  name: Schema.String,
  label: Schema.String,
  surface: DemoSurface,
  kind: Schema.String,
});
export type DemoPresetInfo = typeof DemoPresetInfo.Type;

export const DemoScenarioInfo = Schema.Struct({
  name: Schema.String,
  label: Schema.String,
  steps: Schema.Number,
});
export type DemoScenarioInfo = typeof DemoScenarioInfo.Type;

export const DemoLogEntry = Schema.Struct({
  id: Schema.Number,
  at: Schema.Number,
  label: Schema.String,
  error: Schema.NullOr(Schema.String),
});
export type DemoLogEntry = typeof DemoLogEntry.Type;

export const DemoState = Schema.Struct({
  scenario: Schema.NullOr(Schema.String),
  position: Schema.Number,
  steps: Schema.Number,
  playing: Schema.Boolean,
  log: Schema.Array(DemoLogEntry),
});
export type DemoState = typeof DemoState.Type;

export const DemoScenarios = Schema.Struct({
  scenarios: Schema.Array(DemoScenarioInfo),
  state: DemoState,
});
export type DemoScenarios = typeof DemoScenarios.Type;

export const DemoPresets = Schema.Struct({
  presets: Schema.Array(DemoPresetInfo),
});
export type DemoPresets = typeof DemoPresets.Type;

export const DemoFireRequest = Schema.Union(
  Schema.Struct({ preset: Schema.String }),
  Schema.Struct({ event: DemoEvent })
);
export type DemoFireRequest = typeof DemoFireRequest.Type;

export const DemoScenarioRequest = Schema.Struct({ name: Schema.String });

export const DemoPlayRequest = Schema.Struct({
  intervalMs: Schema.optional(Schema.Number),
});

export const DEMO_API_PATH = "/api/dev/demo";
