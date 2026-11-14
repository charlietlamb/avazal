import { Schema } from "effect";

export const HarnessId = Schema.Literal(
  "capy",
  "cursor",
  "devin",
  "claude",
  "codex",
  "fake"
);
export type HarnessId = typeof HarnessId.Type;

export const Delivery = Schema.Literal("steer", "queue", "interrupt");
export type Delivery = typeof Delivery.Type;

export const Capabilities = Schema.Struct({
  transport: Schema.Literal("stream", "poll"),
  delivery: Schema.NonEmptyArray(Delivery),
  steps: Schema.Boolean,
});
export type Capabilities = typeof Capabilities.Type;

export const Target = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
});
export type Target = typeof Target.Type;
