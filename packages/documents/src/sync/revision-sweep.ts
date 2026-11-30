import { Database } from "@avazal/db/client";
import { documentRevision, organization } from "@avazal/db/schema";
import { and, eq, inArray } from "drizzle-orm";
import { Chunk, Effect, Stream } from "effect";
import {
  DocumentContentStore,
  revisionIdOfKey,
} from "../repositories/content-store";
import { databaseCall } from "../repositories/database-call";

const ID_CHUNK = 500;

/* Removes revision bodies uploaded before `before` that no revision row
   references: writes that lost a race after prepare uploaded the body. */
export const revisionSweep = Effect.gen(function* () {
  const db = yield* Database;
  const content = yield* DocumentContentStore;
  const storedIds = (organizationId: string, ids: readonly string[]) =>
    Effect.forEach(
      Chunk.chunksOf(Chunk.fromIterable(ids), ID_CHUNK),
      (chunk) =>
        databaseCall(() =>
          db
            .select({ id: documentRevision.id })
            .from(documentRevision)
            .where(
              and(
                eq(documentRevision.organizationId, organizationId),
                inArray(documentRevision.id, Chunk.toArray(chunk))
              )
            )
        ),
      { concurrency: 1 }
    ).pipe(Effect.map((pages) => new Set(pages.flat().map((row) => row.id))));
  const sweepPage = (organizationId: string, keys: readonly string[]) =>
    Effect.gen(function* () {
      const stored = yield* storedIds(
        organizationId,
        keys.flatMap((key) => revisionIdOfKey(key) ?? [])
      );
      const orphans = keys.filter(
        (key) => !stored.has(revisionIdOfKey(key) ?? "")
      );
      yield* Effect.forEach(orphans, content.remove, {
        concurrency: 4,
        discard: true,
      });
      return orphans.length;
    });
  const sweepOrganization = (organizationId: string, before: Date) =>
    content.revisionKeys(organizationId, before).pipe(
      Stream.mapEffect((keys) => sweepPage(organizationId, keys)),
      Stream.runFold(0, (sum, removed) => sum + removed)
    );
  return (before: Date) =>
    Effect.gen(function* () {
      const organizations = yield* databaseCall(() =>
        db.select({ id: organization.id }).from(organization)
      );
      const removed = yield* Effect.forEach(
        organizations,
        ({ id }) => sweepOrganization(id, before),
        { concurrency: 2 }
      );
      const total = removed.reduce((sum, count) => sum + count, 0);
      if (total > 0) {
        yield* Effect.logInfo("orphaned document revisions removed").pipe(
          Effect.annotateLogs({ removed: total })
        );
      }
      return total;
    }).pipe(Effect.withSpan("DocumentSync.sweepRevisions"));
});
