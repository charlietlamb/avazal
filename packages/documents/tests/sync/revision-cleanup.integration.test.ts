import { expect, test } from "bun:test";
import type { Database } from "@avazal/db/client";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto-memory-kms-live";
import { seedOrganization } from "@avazal/db/testing/fixtures";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { DocumentRevisionId } from "@avazal/schema/documents/documents";
import { Effect, Either, Layer, Schema, Stream } from "effect";
import { Documents } from "../../src/documents";
import { DocumentsLive } from "../../src/documents-live";
import {
  DocumentContentStore,
  makeDocumentContentStore,
  revisionObjectKey,
} from "../../src/repositories/content-store";
import { revisionSweep } from "../../src/sync/revision-sweep";
import { DocumentSourceAccessDenied, localstackFiles } from "../testing";

const revision = (id: string | null) =>
  Schema.decodeUnknownSync(DocumentRevisionId)(id);

const run = <A, E>(
  program: Effect.Effect<A, E, Documents | DocumentContentStore | Database>
) =>
  Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const { files } = yield* localstackFiles;
        const store = yield* makeDocumentContentStore(files);
        return yield* program.pipe(
          Effect.provide(
            DocumentsLive.pipe(
              Layer.provideMerge(Layer.succeed(DocumentContentStore, store)),
              Layer.provide(DocumentSourceAccessDenied)
            )
          )
        );
      })
    ).pipe(
      Effect.provide(
        WorkspaceCryptoMemoryKmsLive.pipe(Layer.provideMerge(TestDatabase))
      )
    )
  );

const keysOf = (organizationId: string) =>
  Effect.flatMap(DocumentContentStore, (store) =>
    Stream.runFold(
      store.revisionKeys(organizationId, new Date(Date.now() + 60_000)),
      [] as readonly string[],
      (keys, page) => [...keys, ...page]
    )
  );

test(
  "a stale save leaves no body behind and the sweep removes orphans only",
  () =>
    run(
      Effect.gen(function* () {
        const member = yield* seedOrganization("revision_cleanup");
        const docs = yield* Documents;
        const store = yield* DocumentContentStore;
        const node = yield* docs.create(member, {
          parentId: null,
          name: "Notes",
          kind: "file",
          markdown: "first",
        });
        yield* docs.save(member, {
          id: node.id,
          expectedRevisionId: revision(node.revisionId),
          markdown: "second",
        });
        const stale = yield* Effect.either(
          docs.save(member, {
            id: node.id,
            expectedRevisionId: revision(node.revisionId),
            markdown: "stale",
          })
        );
        const afterConflict = (yield* keysOf(member.organizationId)).length;

        const orphan = revisionObjectKey({
          id: "drev_orphan",
          documentId: node.id,
          organizationId: member.organizationId,
        });
        yield* store.put(member.organizationId, orphan, "lost race");
        const sweep = yield* revisionSweep;
        const removed = yield* sweep(new Date(Date.now() + 60_000));
        const remaining = yield* keysOf(member.organizationId);

        expect({
          conflict: Either.isLeft(stale) && stale.left._tag,
          afterConflict,
          removed,
          remaining: remaining.length,
          orphanGone: !remaining.includes(orphan),
          readable: (yield* docs.read(member, node.id)).markdown,
        }).toEqual({
          conflict: "DocumentConflict",
          afterConflict: 2,
          removed: 1,
          remaining: 2,
          orphanGone: true,
          readable: "second",
        });
      })
    ),
  30_000
);
