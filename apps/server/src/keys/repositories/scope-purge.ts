import { parseKeyScope } from "@avazal/crypto/scopes/scope";
import { scopeIdOf } from "@avazal/crypto/sealing/sealed-registry";
import { Database } from "@avazal/db/client";
import { DocumentContentStore } from "@avazal/documents/repositories/content-store";
import { JobQueue, Outcome } from "@avazal/jobs";
import { AttachmentStore } from "@avazal/mail/services/attachments/attachment-store";
import { Clock, Context, Duration, Effect, Layer } from "effect";
import { encodeKeyJob, keyGroupOf } from "../jobs";
import { deleteExpiredAuth, purgeableScopes } from "./purge-candidates";
import { PURGE_BATCH } from "./purge-rows";
import { purgeScope } from "./purge-scope";

const RETENTION = Duration.toMillis(Duration.days(30));
const CONTINUE_AFTER = Duration.seconds(1);

export class ScopePurge extends Context.Tag("@avazal/server/ScopePurge")<
  ScopePurge,
  {
    readonly sweep: Effect.Effect<Outcome>;
    readonly run: (scope: string) => Effect.Effect<Outcome>;
  }
>() {}

export const ScopePurgeLive = Layer.effect(
  ScopePurge,
  Effect.gen(function* () {
    const db = yield* Database;
    const queue = yield* JobQueue;
    const attachments = yield* AttachmentStore;
    const documents = yield* DocumentContentStore;

    const sweep = Effect.gen(function* () {
      const now = yield* Clock.currentTimeMillis;
      const scopes = yield* Effect.promise(() =>
        purgeableScopes(db, new Date(now - RETENTION))
      );
      yield* Effect.forEach(
        scopes,
        ({ scope }) => {
          const job = { _tag: "PurgeScope", scope } as const;
          return queue.send({
            body: encodeKeyJob(job),
            groupId: keyGroupOf(job),
            deduplicationId: `purge:${scope}:${Math.floor(now / Duration.toMillis(Duration.days(1)))}`,
          });
        },
        { discard: true }
      );
      const expired = yield* Effect.promise(() =>
        deleteExpiredAuth(db, new Date(now))
      );
      yield* Effect.logInfo("destroyed scopes sweep").pipe(
        Effect.annotateLogs({ scopes: scopes.length, ...expired })
      );
      return Outcome.Done();
    }).pipe(
      Effect.catchTag("JobQueueError", () =>
        Effect.succeed(Outcome.Defer(Duration.minutes(1)))
      ),
      Effect.withSpan("ScopePurge.sweep")
    );

    const run = (raw: string) =>
      Effect.gen(function* () {
        const scope = parseKeyScope(raw);
        const now = yield* Clock.currentTimeMillis;
        const blobs = scope.startsWith("org:")
          ? Effect.gen(function* () {
              const id = scopeIdOf(scope);
              const mail = yield* attachments.purgeOrganization(
                id,
                PURGE_BATCH
              );
              const files = yield* documents
                .purgeOrganization(id, PURGE_BATCH)
                .pipe(Effect.orDie);
              return {
                count: mail + files,
                remaining: mail === PURGE_BATCH || files === PURGE_BATCH,
              };
            })
          : Effect.succeed({ count: 0, remaining: false });
        const remaining = yield* purgeScope(
          scope,
          new Date(now - RETENTION),
          new Date(now),
          blobs
        ).pipe(Effect.provideService(Database, db));
        return remaining ? Outcome.Defer(CONTINUE_AFTER) : Outcome.Done();
      }).pipe(Effect.withSpan("ScopePurge.handle"));
    return ScopePurge.of({ sweep, run });
  })
);
