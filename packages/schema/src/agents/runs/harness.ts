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

export const CaptainStatus = Schema.Literal(
  "working",
  "waiting",
  "idle",
  "failed"
);
export type CaptainStatus = typeof CaptainStatus.Type;

export const CaptainAvatar = Schema.Struct({
  background: Schema.NullOr(Schema.String),
  emoji: Schema.NullOr(Schema.String),
  picture: Schema.NullOr(Schema.String),
});
export type CaptainAvatar = typeof CaptainAvatar.Type;

export const Captain = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  avatar: CaptainAvatar,
  crew: Schema.Int,
  status: CaptainStatus,
});
export type Captain = typeof Captain.Type;
