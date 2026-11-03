import { Schema } from "effect";

export const ACCOUNT_MISMATCH = "account_mismatch";

export const SnapshotSynced = Schema.Struct({
  teamId: Schema.String,
  status: Schema.Literal("synced"),
});
export type SnapshotSynced = typeof SnapshotSynced.Type;

export const SnapshotSkipped = Schema.Struct({
  teamId: Schema.String,
  status: Schema.Literal("skipped"),
  reason: Schema.String,
});
export type SnapshotSkipped = typeof SnapshotSkipped.Type;

export const SnapshotOutcome = Schema.Union(SnapshotSynced, SnapshotSkipped);
export type SnapshotOutcome = typeof SnapshotOutcome.Type;

export const snapshotSkipped = (
  teamId: string,
  reason: string
): SnapshotSkipped => ({ teamId, status: "skipped", reason });
