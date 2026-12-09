import {
  Clock,
  Context,
  Duration,
  Effect,
  Layer,
  Option,
  Schedule,
  Schema,
} from "effect";
import type { DoorResult } from "../../../intake/delivery";
import { IntakeStore } from "../../../intake/store/intake-store";
import type { StoreUnavailable } from "../../../schema/errors";
import { SourceId } from "../../../schema/ids";
import { isSlackFailure, SlackApi } from "../api/slack-api";
import { SlackLimits } from "../api/slack-budget";
import {
  conversationsHistory,
  conversationsReplies,
} from "../api/slack-methods";
import { SlackPeople } from "../api/slack-people";
import { MessageCore } from "../events/slack-events";
import { type ChannelRecord, StoredSlackJson } from "../events/stored-slack";
import { SlackLifecycle } from "../lifecycle/slack-lifecycle";
import { messageKey } from "../mapping/message-mapping";
import { usersOf } from "../mapping/message-people";
import type { BackfillRow } from "../store/backfill-repository";
import { SlackChannels } from "../store/slack-channels";
import { SlackConnections } from "../store/slack-connections";
import { SlackTargetsStore } from "../store/slack-targets-store";

const BATCH = 10;
const SWEEP_EVERY = Duration.seconds(1);
const MAX_ERASURE_RETRIES = 5;
const DAY_SECONDS = 86_400;

const encodeStored = Schema.encodeSync(StoredSlackJson);
const Stamped = Schema.Struct({
  ts: Schema.String,
  thread_ts: Schema.optional(Schema.String),
  reply_count: Schema.optional(Schema.Number),
});
const decodeStamped = Schema.decodeUnknownOption(Stamped);

const threadParents = (messages: readonly unknown[]) =>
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

const decodeCore = Schema.decodeUnknownOption(MessageCore);

const pageUsers = (messages: readonly unknown[]) =>
  messages.flatMap((message) =>
    usersOf(Option.getOrUndefined(decodeCore(message)))
  );

const keyOf = (channel: string, message: unknown) =>
  Option.map(decodeStamped(message), (found) => messageKey(channel, found.ts));

export class BackfillRunner extends Context.Tag(
  "@avazal/ledger/BackfillRunner"
)<
  BackfillRunner,
  {
    readonly runOnce: Effect.Effect<number, StoreUnavailable>;
    readonly run: Effect.Effect<never, never, never>;
  }
>() {}

export const BackfillRunnerLive = Layer.effect(
  BackfillRunner,
  Effect.gen(function* () {
    const api = yield* SlackApi;
    const limits = yield* SlackLimits;
    const connections = yield* SlackConnections;
    const channels = yield* SlackChannels;
    const store = yield* SlackTargetsStore;
    const intake = yield* IntakeStore;
    const lifecycle = yield* SlackLifecycle;
    const people = yield* SlackPeople;
    const withApi = Effect.provideService(SlackApi, api);

    const storePage = (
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
        const named = yield* people.named(
          row.org_id,
          row.source_id,
          pageUsers(kept)
        );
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
              people: named,
              messages: kept,
            }),
          },
        });
      }).pipe(
        Effect.repeat({
          while: (result: DoorResult | "empty") =>
            result !== "empty" &&
            result._tag === "dropped" &&
            result.reason === "erased",
          times: MAX_ERASURE_RETRIES,
        })
      );

    const fetchHistory = (
      row: BackfillRow,
      token: Parameters<typeof conversationsHistory>[1],
      nowSeconds: number
    ) =>
      conversationsHistory(row.source_id, token, {
        channel: row.channel_id,
        cursor: row.history_cursor ?? undefined,
        limit: limits.historyPageSize,
        oldest: String(nowSeconds - row.depth_days * DAY_SECONDS),
      });

    type Token = Parameters<typeof conversationsHistory>[1];

    const historyStep = (
      row: BackfillRow,
      token: Token,
      record: ChannelRecord
    ) =>
      Effect.gen(function* () {
        const nowSeconds = Math.floor((yield* Clock.currentTimeMillis) / 1000);
        const page = yield* fetchHistory(row, token, nowSeconds).pipe(withApi);
        yield* storePage(
          row,
          record,
          page.messages,
          `history:${row.history_cursor ?? "first"}`
        );
        const threads = [
          ...new Set([...row.threads, ...threadParents(page.messages)]),
        ];
        const historyDone = page.nextCursor === undefined;
        return yield* store.saveProgress(row.org_id, row.batch_id, {
          historyCursor: page.nextCursor,
          historyDone,
          threads,
          thread: undefined,
          replyCursor: undefined,
          done: historyDone && threads.length === 0,
        });
      });

    const repliesStep = (
      row: BackfillRow,
      token: Token,
      record: ChannelRecord
    ) =>
      Effect.gen(function* () {
        const thread = row.thread ?? row.threads[0];
        if (thread === undefined) {
          return yield* store.saveProgress(row.org_id, row.batch_id, {
            historyCursor: undefined,
            historyDone: true,
            threads: [],
            thread: undefined,
            replyCursor: undefined,
            done: true,
          });
        }
        const waiting = row.threads.filter((other) => other !== thread);
        const page = yield* conversationsReplies(row.source_id, token, {
          channel: row.channel_id,
          ts: thread,
          cursor: row.reply_cursor ?? undefined,
          limit: limits.historyPageSize,
        }).pipe(withApi);
        const replies =
          row.reply_cursor === null ? page.messages.slice(1) : page.messages;
        yield* storePage(
          row,
          record,
          replies,
          `replies:${thread}:${row.reply_cursor ?? "first"}`
        );
        const more = page.nextCursor !== undefined;
        return yield* store.saveProgress(row.org_id, row.batch_id, {
          historyCursor: undefined,
          historyDone: true,
          threads: waiting,
          thread: more ? thread : undefined,
          replyCursor: page.nextCursor,
          done: !more && waiting.length === 0,
        });
      });

    const stepOf = (row: BackfillRow) =>
      Effect.gen(function* () {
        const holder = yield* connections.holder(row.org_id, row.source_id, {
          channel: row.channel_id,
        });
        const known = yield* channels.read(
          row.org_id,
          row.source_id,
          row.channel_id
        );
        if (Option.isNone(holder) || Option.isNone(known)) {
          return;
        }
        const { token } = holder.value;
        const record: ChannelRecord = {
          id: row.channel_id,
          name: known.value.name,
          topic: known.value.topic,
          teamId: known.value.teamId,
          restricted: known.value.restricted,
        };
        return yield* (
          row.history_done
            ? repliesStep(row, token, record)
            : historyStep(row, token, record)
        ).pipe(
          Effect.catchIf(isSlackFailure, (failure) =>
            lifecycle.callFailed(
              { orgId: row.org_id, sourceId: row.source_id },
              {
                channel: row.channel_id,
                slackUserId: holder.value.slackUserId,
              },
              failure
            )
          )
        );
      }).pipe(
        Effect.annotateLogs({ sourceId: row.source_id, batchId: row.batch_id }),
        Effect.withSpan("BackfillRunner.step")
      );

    const runOnce = store.running(BATCH).pipe(
      Effect.flatMap((rows) =>
        Effect.as(
          Effect.forEach(rows, stepOf, {
            concurrency: "unbounded",
            discard: true,
          }),
          rows.length
        )
      ),
      Effect.withSpan("BackfillRunner.runOnce")
    );

    const run = runOnce.pipe(
      Effect.catchAll((error) =>
        Effect.logWarning("backfill sweep failed", error)
      ),
      Effect.repeat(Schedule.spaced(SWEEP_EVERY))
    ) as Effect.Effect<never>;

    return BackfillRunner.of({ runOnce, run });
  })
);
