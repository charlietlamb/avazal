import {
  Clock,
  Context,
  Duration,
  Effect,
  Layer,
  Option,
  Schedule,
} from "effect";
import type { StoreUnavailable } from "../../../schema/errors";
import { SlackApi, type SlackFailure } from "../api/slack-api";
import { SlackLimits } from "../api/slack-budget";
import {
  conversationsHistory,
  conversationsReplies,
} from "../api/slack-methods";
import type { ChannelRecord } from "../events/stored-slack";
import { SlackLifecycle } from "../lifecycle/slack-lifecycle";
import type { BackfillRow } from "../store/backfill-repository";
import { SlackChannels } from "../store/slack-channels";
import { SlackInstalls } from "../store/slack-installs";
import { SlackTargetsStore } from "../store/slack-targets-store";
import { makePageWriter, threadParents } from "./backfill-page";

const BATCH = 10;
const SWEEP_EVERY = Duration.seconds(1);
const DAY_SECONDS = 86_400;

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
    const installs = yield* SlackInstalls;
    const channels = yield* SlackChannels;
    const store = yield* SlackTargetsStore;
    const writePage = yield* makePageWriter;
    const lifecycle = yield* SlackLifecycle;
    const withApi = Effect.provideService(SlackApi, api);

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
        const acknowledged = yield* writePage(
          row,
          record,
          page.messages,
          `history:${row.history_cursor ?? "first"}`
        );
        if (!acknowledged) {
          return;
        }
        const threads = [
          ...new Set([...row.threads, ...threadParents(page.messages)]),
        ];
        const historyDone = page.nextCursor === undefined;
        return yield* store.saveProgress(row.org_id, row.batch_id, row.pages, {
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
          return yield* store.saveProgress(
            row.org_id,
            row.batch_id,
            row.pages,
            {
              historyCursor: undefined,
              historyDone: true,
              threads: [],
              thread: undefined,
              replyCursor: undefined,
              done: true,
            }
          );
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
        const acknowledged = yield* writePage(
          row,
          record,
          replies,
          `replies:${thread}:${row.reply_cursor ?? "first"}`
        );
        if (!acknowledged) {
          return;
        }
        const more = page.nextCursor !== undefined;
        return yield* store.saveProgress(row.org_id, row.batch_id, row.pages, {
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
        const token = yield* installs.token(row.org_id, row.source_id);
        const known = yield* channels.read(
          row.org_id,
          row.source_id,
          row.channel_id
        );
        if (Option.isNone(token) || Option.isNone(known)) {
          return;
        }
        const record: ChannelRecord = {
          id: row.channel_id,
          name: known.value.name,
          topic: known.value.topic,
          teamId: known.value.teamId,
        };
        return yield* row.history_done
          ? repliesStep(row, token.value, record)
          : historyStep(row, token.value, record);
      }).pipe(
        Effect.catchIf(
          (failure): failure is SlackFailure =>
            failure._tag === "SlackApiError" ||
            failure._tag === "SlackUnreachable",
          (failure) =>
            lifecycle.callFailed(
              { orgId: row.org_id, sourceId: row.source_id },
              row.channel_id,
              failure
            )
        ),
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
