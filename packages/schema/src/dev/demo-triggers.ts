import { Schema } from "effect";

export const DEMO_EVENTS = [
  "email",
  "message",
  "reply",
  "dm",
  "reaction",
  "typing",
  "edit",
  "file",
] as const;

export const DemoEvent = Schema.Literal(...DEMO_EVENTS);
export type DemoEvent = typeof DemoEvent.Type;

export const DemoArgs = Schema.Record({
  key: Schema.String,
  value: Schema.String,
});
export type DemoArgs = typeof DemoArgs.Type;

export const DemoPreset = Schema.Struct({
  name: Schema.String,
  label: Schema.String,
  args: DemoArgs,
});
export type DemoPreset = typeof DemoPreset.Type;

export const DemoEventEntry = Schema.Struct({
  event: DemoEvent,
  label: Schema.String,
  fields: Schema.Array(Schema.String),
  presets: Schema.Array(DemoPreset),
});
export type DemoEventEntry = typeof DemoEventEntry.Type;

export const DemoStoryStep = Schema.Struct({
  afterMs: Schema.Number,
  event: DemoEvent,
  preset: Schema.String,
});
export type DemoStoryStep = typeof DemoStoryStep.Type;

export const DemoStory = Schema.Struct({
  name: Schema.String,
  label: Schema.String,
  steps: Schema.Array(DemoStoryStep),
});
export type DemoStory = typeof DemoStory.Type;

export const DemoCatalogue = Schema.Struct({
  events: Schema.Array(DemoEventEntry),
  stories: Schema.Array(DemoStory),
});
export type DemoCatalogue = typeof DemoCatalogue.Type;

export const DemoTriggerRequest = Schema.Struct({
  event: DemoEvent,
  preset: Schema.optional(Schema.String),
  args: Schema.optional(DemoArgs),
});
export type DemoTriggerRequest = typeof DemoTriggerRequest.Type;

export const DemoStoryRequest = Schema.Struct({ story: Schema.String });

export const DemoFired = Schema.Struct({
  event: DemoEvent,
  summary: Schema.String,
});
export type DemoFired = typeof DemoFired.Type;

export const DemoStoryStarted = Schema.Struct({
  story: Schema.String,
  steps: Schema.Number,
  durationMs: Schema.Number,
});

export const DemoError = Schema.Struct({ error: Schema.String });

export const DEMO_PATHS = {
  catalogue: "/api/dev/demo",
  trigger: "/api/dev/demo/trigger",
  story: "/api/dev/demo/story",
} as const;
