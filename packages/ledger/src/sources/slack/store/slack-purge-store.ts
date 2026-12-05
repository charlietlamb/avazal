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
  carryingDeliveries,
  claimWipeJobs,
  clearScope,
  coveredEvents,
  eraseMessage,
  eraseSource,
  eraseUninstalled,
  finishWipe,
  replaceBody,
  replacePayload,
  scopesOf,
  shredChannel,
  type WipeJob,
  whileUninstalled,
} from "./purge-repository";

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
      orgId: string,
      sourceId: string,
      key: string
    ) => Rows<{ readonly id: string; readonly key_scope: string }>;
    readonly replaceBody: (
      orgId: string,
      eventId: string,
      body: Uint8Array
    ) => Done;
    readonly carryingDeliveries: (
      orgId: string,
      sourceId: string,
      key: string
    ) => Rows<{
      readonly id: string;
      readonly key_scope: string;
      readonly message_keys: readonly string[];
      readonly payload: Uint8Array | null;
    }>;
    readonly replacePayload: (
      orgId: string,
      deliveryId: string,
      payload: Uint8Array | null,
      messageKeys: readonly string[]
    ) => Done;
    readonly scopesOf: (
      orgId: string,
      sourceId: string,
      channelId: string | undefined
    ) => Rows<string>;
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

      coveredEvents: (orgId, sourceId, key) =>
        coveredEvents(db, orgId, sourceId, key),

      replaceBody: (orgId, eventId, body) =>
        Effect.asVoid(replaceBody(db, orgId, eventId, body)),

      carryingDeliveries: (orgId, sourceId, key) =>
        carryingDeliveries(db, orgId, sourceId, key),

      replacePayload: (orgId, deliveryId, payload, messageKeys) =>
        Effect.asVoid(
          replacePayload(db, orgId, deliveryId, payload, messageKeys)
        ),

      scopesOf: (orgId, sourceId, channelId) =>
        Effect.map(scopesOf(db, orgId, sourceId, channelId), (rows) =>
          rows.map((row) => row.key_scope)
        ),

      clearScope: (orgId, keyScope) =>
        Effect.asVoid(clearScope(db, orgId, keyScope)),
    });
  })
);
