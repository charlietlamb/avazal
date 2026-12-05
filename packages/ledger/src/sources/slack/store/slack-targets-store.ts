import { Keyring } from "@avazal/crypto/keys/keyring";
import { ledgerScope } from "@avazal/crypto/scopes/scope";
import { Clock, Context, Duration, Effect, Layer } from "effect";
import { LedgerDatabase } from "../../../db/ledger-database";
import type { StoreUnavailable } from "../../../schema/errors";
import { hashedId } from "../../../store/event-version";
import {
  type BackfillRow,
  createBackfill,
  erasedMessages,
  type Progress,
  readBackfill,
  runningBackfills,
  saveProgress,
} from "./backfill-repository";
import {
  type ChosenChannel,
  chooseTarget,
  type DueCheck,
  deselectTarget,
  dueChecks,
  homeUsers,
  listTargets,
  setMembersMayChoose,
  type TargetRow,
  touchHomeUser,
} from "./targets-repository";

type Failure = StoreUnavailable;

export class SlackTargetsStore extends Context.Tag(
  "@avazal/ledger/SlackTargetsStore"
)<
  SlackTargetsStore,
  {
    readonly choose: (
      orgId: string,
      sourceId: string,
      channelId: string,
      chosen: ChosenChannel
    ) => Effect.Effect<number | undefined, Failure>;
    readonly deselect: (
      orgId: string,
      sourceId: string,
      channelId: string
    ) => Effect.Effect<number | undefined, Failure>;
    readonly setMembersMayChoose: (
      orgId: string,
      sourceId: string,
      value: boolean
    ) => Effect.Effect<void, Failure>;
    readonly list: (
      orgId: string,
      sourceId: string
    ) => Effect.Effect<readonly TargetRow[], Failure>;
    readonly dueChecks: (
      age: Duration.Duration,
      limit: number
    ) => Effect.Effect<readonly DueCheck[], Failure>;
    readonly touchHome: (
      orgId: string,
      sourceId: string,
      slackUserId: string
    ) => Effect.Effect<void, Failure>;
    readonly homeUsers: (
      orgId: string,
      sourceId: string
    ) => Effect.Effect<readonly string[], Failure>;
    readonly startBackfill: (
      orgId: string,
      sourceId: string,
      channelId: string,
      generation: number,
      depthDays: number
    ) => Effect.Effect<string, Failure>;
    readonly backfill: (
      orgId: string,
      batchId: string
    ) => Effect.Effect<BackfillRow | undefined, Failure>;
    readonly running: (
      limit: number
    ) => Effect.Effect<readonly BackfillRow[], Failure>;
    readonly saveProgress: (
      orgId: string,
      batchId: string,
      progress: Progress
    ) => Effect.Effect<void, Failure>;
    readonly erased: (
      orgId: string,
      sourceId: string,
      keys: readonly string[]
    ) => Effect.Effect<ReadonlySet<string>, Failure>;
  }
>() {}

const now = Effect.map(Clock.currentTimeMillis, (millis) => new Date(millis));

export const SlackTargetsStoreLive = Layer.effect(
  SlackTargetsStore,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const keyring = yield* Keyring;
    return SlackTargetsStore.of({
      choose: (orgId, sourceId, channelId, chosen) =>
        Effect.zipRight(
          keyring
            .create(ledgerScope(orgId, sourceId, channelId))
            .pipe(Effect.orDie),
          Effect.flatMap(now, (at) =>
            chooseTarget(db, orgId, sourceId, channelId, chosen, at)
          )
        ).pipe(Effect.withSpan("SlackTargetsStore.choose")),

      deselect: (orgId, sourceId, channelId) =>
        deselectTarget(db, orgId, sourceId, channelId).pipe(
          Effect.withSpan("SlackTargetsStore.deselect")
        ),

      setMembersMayChoose: (orgId, sourceId, value) =>
        setMembersMayChoose(db, orgId, sourceId, value).pipe(
          Effect.asVoid,
          Effect.withSpan("SlackTargetsStore.setMembersMayChoose")
        ),

      list: (orgId, sourceId) =>
        listTargets(db, orgId, sourceId).pipe(
          Effect.withSpan("SlackTargetsStore.list")
        ),

      dueChecks: (age, limit) =>
        Effect.flatMap(now, (at) =>
          dueChecks(db, new Date(at.getTime() - Duration.toMillis(age)), limit)
        ).pipe(Effect.withSpan("SlackTargetsStore.dueChecks")),

      touchHome: (orgId, sourceId, slackUserId) =>
        Effect.flatMap(now, (at) =>
          touchHomeUser(db, orgId, sourceId, slackUserId, at)
        ).pipe(Effect.asVoid, Effect.withSpan("SlackTargetsStore.touchHome")),

      homeUsers: (orgId, sourceId) =>
        homeUsers(db, orgId, sourceId).pipe(
          Effect.map((rows) => rows.map((row) => row.slack_user_id)),
          Effect.withSpan("SlackTargetsStore.homeUsers")
        ),

      startBackfill: (orgId, sourceId, channelId, generation, depthDays) =>
        Effect.gen(function* () {
          const at = yield* now;
          const batchId = hashedId(
            "bat",
            orgId,
            sourceId,
            channelId,
            generation,
            at.getTime()
          );
          yield* createBackfill(
            db,
            orgId,
            sourceId,
            channelId,
            batchId,
            generation,
            depthDays,
            at
          );
          return batchId;
        }).pipe(Effect.withSpan("SlackTargetsStore.startBackfill")),

      backfill: (orgId, batchId) =>
        readBackfill(db, orgId, batchId).pipe(
          Effect.map((found) =>
            found._tag === "Some" ? found.value : undefined
          ),
          Effect.withSpan("SlackTargetsStore.backfill")
        ),

      running: (limit) =>
        runningBackfills(db, limit).pipe(
          Effect.withSpan("SlackTargetsStore.running")
        ),

      saveProgress: (orgId, batchId, progress) =>
        Effect.flatMap(now, (at) =>
          saveProgress(db, orgId, batchId, progress, at)
        ).pipe(
          Effect.asVoid,
          Effect.withSpan("SlackTargetsStore.saveProgress")
        ),

      erased: (orgId, sourceId, keys) =>
        erasedMessages(db, orgId, sourceId, keys).pipe(
          Effect.map((rows) => new Set(rows.map((row) => row.key))),
          Effect.withSpan("SlackTargetsStore.erased")
        ),
    });
  })
);
