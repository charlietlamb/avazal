import { Schema } from "effect";
import { Seq } from "./ids";

export const MAX_WATCH_MS = 25_000;

export const WatchQuery = Schema.Struct({
  afterSeq: Seq,
  waitMs: Schema.optionalWith(
    Schema.Int.pipe(Schema.between(0, MAX_WATCH_MS)),
    { default: () => MAX_WATCH_MS }
  ),
});
export type WatchQuery = typeof WatchQuery.Type;

export const WatchResult = Schema.Struct({ seq: Seq });
export type WatchResult = typeof WatchResult.Type;
