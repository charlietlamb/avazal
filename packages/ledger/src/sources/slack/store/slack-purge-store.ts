import {
  Clock,
  Context,
  Duration,
  Effect,
  Layer,
  Option,
  Random,
} from "effect";
import { LedgerDatabase } from "../../../db/ledger-database";
import { IntakeLimits } from "../../../intake/intake-limits";
import type { StoreUnavailable } from "../../../schema/errors";
import {
  eraseMessage,
  eraseSource,
  eraseUninstalled,
  shredChannel,
} from "./purge-repository";
import {
  type CarryingDelivery,
  carryingDeliveries,
  clearScope,
  coveredEvents,
  replaceBody,
  rewriteDelivery,
  scopesOf,
} from "./wipe-content-repository";
import {
  claimWipeJobs,
  finishWipe,
  type WipeJob,
  whileUninstalled,
} from "./wipe-job-repository";

type Rows<A> = Effect.Effect<readonly A[], StoreUnavailable>;
type Done = Effect.Effect<void, StoreUnavailable>;

export interface WipeClaim {
  readonly jobs: readonly WipeJob[];
  readonly token: string;
}

export class SlackPurgeStore extends Context.Tag(
  "@avazal/ledger/SlackPurgeStore"
)<
  SlackPurgeStore,
  {
    readonly eraseMessage: (
      orgId: string,
      sourceId: string,
      channelId: string,
      key: string
    ) => Done;
    readonly shredChannel: (
      orgId: string,
      sourceId: string,
      channelId: string
    ) => Done;
    readonly eraseSource: (orgId: string, sourceId: string) => Done;
    readonly eraseUninstalled: (
      orgId: string,
      sourceId: string,
      disabledAt: Date
    ) => Effect.Effect<boolean, StoreUnavailable>;
    readonly claim: (
      limit: number
    ) => Effect.Effect<WipeClaim, StoreUnavailable>;
    readonly finish: (job: WipeJob, token: string) => Done;
    readonly whileUninstalled: <A>(
      job: WipeJob,
      body: Effect.Effect<A, StoreUnavailable>
    ) => Effect.Effect<Option.Option<A>, StoreUnavailable>;
    readonly coveredEvents: (
      job: WipeJob
    ) => Rows<{ readonly id: string; readonly key_scope: string }>;
    readonly replaceBody: (
      orgId: string,
      eventId: string,
      body: Uint8Array
    ) => Done;
    readonly carryingDeliveries: (
      job: WipeJob
    ) => Rows<{ readonly id: string }>;
    readonly rewriteDelivery: (
      job: WipeJob,
      deliveryId: string,
      rewrite: (delivery: CarryingDelivery) => Effect.Effect<Uint8Array | null>
    ) => Done;
    readonly scopesOf: (job: WipeJob) => Rows<string>;
    readonly clearScope: (orgId: string, keyScope: string) => Done;
  }
>() {}

const now = Effect.map(Clock.currentTimeMillis, (millis) => new Date(millis));

export const SlackPurgeStoreLive = Layer.effect(
  SlackPurgeStore,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const limits = yield* IntakeLimits;

    return SlackPurgeStore.of({
      eraseMessage: (orgId, sourceId, channelId, key) =>
        Effect.flatMap(now, (at) =>
          eraseMessage(db, orgId, sourceId, channelId, key, at)
        ).pipe(Effect.withSpan("SlackPurgeStore.eraseMessage")),

      shredChannel: (orgId, sourceId, channelId) =>
        Effect.flatMap(now, (at) =>
          shredChannel(db, orgId, sourceId, channelId, at)
        ).pipe(Effect.withSpan("SlackPurgeStore.shredChannel")),

      eraseSource: (orgId, sourceId) =>
        Effect.flatMap(now, (at) => eraseSource(db, orgId, sourceId, at)).pipe(
          Effect.withSpan("SlackPurgeStore.eraseSource")
        ),

      eraseUninstalled: (orgId, sourceId, disabledAt) =>
        Effect.flatMap(now, (at) =>
          eraseUninstalled(db, orgId, sourceId, disabledAt, at)
        ).pipe(Effect.withSpan("SlackPurgeStore.eraseUninstalled")),

      claim: (limit) =>
        Effect.gen(function* () {
          const at = yield* now;
          const token = (yield* Random.next).toString(36).slice(2);
          const jobs = yield* claimWipeJobs(db, limit, {
            now: at,
            until: new Date(at.getTime() + Duration.toMillis(limits.lease)),
            token,
          });
          return { jobs, token };
        }).pipe(Effect.withSpan("SlackPurgeStore.claim")),

      finish: (job, token) =>
        Effect.flatMap(now, (at) => finishWipe(db, job, token, at)).pipe(
          Effect.asVoid,
          Effect.withSpan("SlackPurgeStore.finish")
        ),

      whileUninstalled: (job, body) =>
        whileUninstalled(db, job, () => Effect.runPromiseExit(body)).pipe(
          Effect.flatMap(
            Option.match({
              onNone: () => Effect.succeedNone,
              onSome: Effect.asSome,
            })
          ),
          Effect.withSpan("SlackPurgeStore.whileUninstalled")
        ),

      coveredEvents: (job) => coveredEvents(db, job),

      replaceBody: (orgId, eventId, body) =>
        replaceBody(db, orgId, eventId, body),

      carryingDeliveries: (job) => carryingDeliveries(db, job),

      rewriteDelivery: (job, deliveryId, rewrite) =>
        rewriteDelivery(db, job, deliveryId, rewrite).pipe(
          Effect.withSpan("SlackPurgeStore.rewriteDelivery")
        ),

      scopesOf: (job) => scopesOf(db, job),

      clearScope: (orgId, keyScope) =>
        Effect.asVoid(clearScope(db, orgId, keyScope)),
    });
  })
);
