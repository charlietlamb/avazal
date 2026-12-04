import { Schema } from "effect";
import { LinkOp } from "../schema/link";
import { LogTier } from "../schema/tier";
import { Nullable } from "../store/event-columns";

export const LogRow = Schema.Struct({
  seq: Schema.NumberFromString,
  key: Schema.String,
  from: Schema.String,
  to: Schema.String,
  rel: Schema.String,
  op: LinkOp,
  tier: LogTier,
  confidence: Schema.Number,
  method: Schema.String,
  linkerVersion: Schema.String,
  evidenceHash: Schema.String,
  decidedBy: Nullable(Schema.String),
});
export type LogRow = typeof LogRow.Type;
