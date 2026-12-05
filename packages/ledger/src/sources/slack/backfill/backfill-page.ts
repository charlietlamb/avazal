import { Effect, Option, Schema } from "effect";
import type { DoorResult } from "../../../intake/delivery";
import { IntakeStore } from "../../../intake/store/intake-store";
import { SourceId } from "../../../schema/ids";
import { type ChannelRecord, StoredSlackJson } from "../events/stored-slack";
import { messageKey } from "../mapping/message-mapping";
import type { BackfillRow } from "../store/backfill-repository";
import { SlackTargetsStore } from "../store/slack-targets-store";

const MAX_ERASURE_RETRIES = 5;

const encodeStored = Schema.encodeSync(StoredSlackJson);
const Timestamp = Schema.Struct({ ts: Schema.String });
const decodeTimestamp = Schema.decodeUnknownOption(Timestamp);
const Stamped = Schema.Struct({
  ...Timestamp.fields,
  thread_ts: Schema.optional(Schema.String),
  reply_count: Schema.optional(Schema.Number),
});
const decodeStamped = Schema.decodeUnknownOption(Stamped);

export const threadParents = (messages: readonly unknown[]) =>
  messages.flatMap((message) =>
    Option.match(decodeStamped(message), {
      onNone: () => [],
      onSome: (found) =>
        (found.reply_count ?? 0) > 0 &&
        (found.thread_ts === undefined || found.thread_ts === found.ts)
          ? [found.ts]
          : [],
    })
  );

const keyOf = (channel: string, message: unknown) =>
  Option.map(decodeTimestamp(message), ({ ts }) => messageKey(channel, ts));

const isDropped = (result: DoorResult | "empty") =>
  result !== "empty" && result._tag === "dropped";

export const makePageWriter = Effect.gen(function* () {
  const store = yield* SlackTargetsStore;
  const intake = yield* IntakeStore;

  return (
    row: BackfillRow,
    record: ChannelRecord,
    messages: readonly unknown[],
    pageKey: string
  ) =>
    Effect.gen(function* () {
      const keys = messages.flatMap((message) =>
        Option.toArray(keyOf(row.channel_id, message))
      );
      const erased = yield* store.erased(row.org_id, row.source_id, keys);
      const kept = messages.filter((message) =>
        Option.match(keyOf(row.channel_id, message), {
          onNone: () => true,
          onSome: (key) => !erased.has(key),
        })
      );
      if (kept.length === 0) {
        return "empty" as const;
      }
      return yield* intake.store(row.org_id, {
        sourceId: SourceId.make(row.source_id),
        batchId: row.batch_id,
        deliveryKey: `backfill:${row.batch_id}:${pageKey}`,
        target: row.channel_id,
        targetGeneration: row.generation,
        messageKeys: kept.flatMap((message) =>
          Option.toArray(keyOf(row.channel_id, message))
        ),
        payload: {
          headers: {},
          body: encodeStored({
            kind: "page",
            channel: record,
            messages: kept,
          }),
        },
      });
    }).pipe(
      Effect.repeat({
        while: (result) => isDropped(result) && result.reason === "erased",
        times: MAX_ERASURE_RETRIES,
      }),
      Effect.flatMap((result) =>
        isDropped(result)
          ? Effect.logWarning("backfill page not accepted").pipe(
              Effect.annotateLogs({ reason: result.reason }),
              Effect.as(false)
            )
          : Effect.succeed(true)
      )
    );
});
