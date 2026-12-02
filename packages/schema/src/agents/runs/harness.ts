import { Schema } from "effect";

export const HarnessId = Schema.Literal(
  "capy",
  "cursor",
  "devin",
  "claude",
  "codex",
  "hoplite",
  "fake"
);
export type HarnessId = typeof HarnessId.Type;

export const Delivery = Schema.Literal("steer", "queue", "interrupt");
export type Delivery = typeof Delivery.Type;

export interface Capabilities {
  readonly delivery: readonly Delivery[];
  readonly steps: boolean;
  readonly transport: "stream" | "poll" | "push" | "link";
}

export const Target = Schema.Struct({
  id: Schema.String.annotations({
    description:
      "The project, repository or environment an agent works in, from its connection's targets.",
  }),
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
  id: Schema.String.annotations({
    description: "The captain's id in its connection's captains.",
  }),
  name: Schema.String,
  avatar: CaptainAvatar,
  crew: Schema.Int,
  status: CaptainStatus,
});
export type Captain = typeof Captain.Type;

export const CaptainSnapshot = Captain.pick("id", "name", "avatar", "crew");
export type CaptainSnapshot = typeof CaptainSnapshot.Type;
