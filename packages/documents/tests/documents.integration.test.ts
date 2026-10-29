import { expect, test } from "bun:test";
import { CryptoMemoryKmsLive } from "@avazal/crypto/layers";
import { Database } from "@avazal/db/client";
import { documentBinding, documentRevision, fileNode } from "@avazal/db/schema";
import {
  DocumentConflict,
  DocumentInvalid,
  DocumentNotFound,
  DocumentRevisionId,
  DocumentStorageFailed,
} from "@avazal/schema/documents";
import { seedMember, seedOrganization } from "@avazal/testing/fixtures";
import { makeTestBucket } from "@avazal/testing/test-bucket";
import { TestDatabase } from "@avazal/testing/test-database";
import { localstackUrl } from "@avazal/testing/test-queue";
import { eq } from "drizzle-orm";
import { Effect, Either, Layer, Schema } from "effect";
import { Files } from "files-sdk";
import { s3 } from "files-sdk/s3";
import { Documents } from "../src/documents";
import { DocumentsLive } from "../src/documents-live";
import {
  DocumentContentStore,
  makeDocumentContentStore,
} from "../src/repositories/content-store";
import { DocumentSourceAccessDenied } from "../src/source-access";

const infrastructure = CryptoMemoryKmsLive.pipe(
  Layer.provideMerge(TestDatabase)
);
const run = <A, E>(
  program: Effect.Effect<A, E, Documents | Database>,
  transform: (
    store: typeof DocumentContentStore.Service
  ) => typeof DocumentContentStore.Service = (store) => store
) =>
  Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const bucket = yield* makeTestBucket;
        const endpoint = yield* localstackUrl;
        const files = yield* Effect.acquireRelease(
          Effect.sync(
            () =>
              new Files({
                adapter: s3({
                  bucket: bucket.bucket,
                  region: "us-east-2",
                  endpoint,
                  forcePathStyle: true,
                  credentials: { accessKeyId: "test", secretAccessKey: "test" },
                }),
                retries: 0,
              })
          ),
          (value) => Effect.sync(() => value.raw.destroy())
        );
        const store = yield* makeDocumentContentStore(files);
        return yield* program.pipe(
          Effect.provide(
            DocumentsLive.pipe(
              Layer.provide(
                Layer.succeed(DocumentContentStore, transform(store))
              ),
              Layer.provide(DocumentSourceAccessDenied)
            )
          )
        );
      })
    ).pipe(Effect.provide(infrastructure))
  );
const revision = (id: string | null) =>
  Schema.decodeUnknownSync(DocumentRevisionId)(id);

test(
  "native documents preserve Markdown, CAS saves and isolate author drafts",
  () =>
    run(
      Effect.gen(function* () {
        const member = yield* seedOrganization("docs");
        const colleague = yield* seedMember(member.organizationId, "colleague");
        const stranger = yield* seedOrganization("other");
        const docs = yield* Documents;
        const node = yield* docs.create(member, {
          parentId: null,
          name: "Roadmap",
          kind: "file",
          markdown: "# Hello\n\n日本語 🦦\n",
        });
        expect((yield* docs.read(member, node.id)).markdown).toBe(
          "# Hello\n\n日本語 🦦\n"
        );
        const denied = yield* docs.read(stranger, node.id).pipe(Effect.either);
        expect(Either.isLeft(denied) && denied.left).toBeInstanceOf(
          DocumentNotFound
        );
        const results = yield* Effect.all(
          ["first", "second"].map((markdown) =>
            docs
              .save(member, {
                id: node.id,
                expectedRevisionId: revision(node.revisionId),
                markdown,
              })
              .pipe(Effect.either)
          ),
          { concurrency: "unbounded" }
        );
        expect(results.filter(Either.isRight)).toHaveLength(1);
        expect(results.filter(Either.isLeft)[0]?.left).toBeInstanceOf(
          DocumentConflict
        );
        const saved = yield* docs.read(member, node.id);
        const draft = yield* docs.saveDraft(member, {
          id: node.id,
          baseRevisionId: revision(saved.node.revisionId),
          expectedGeneration: 0,
          markdown: "private edit",
        });
        expect(draft.draft?.generation).toBe(1);
        expect((yield* docs.read(colleague, node.id)).draft).toBeNull();
        const attempts = yield* Effect.all(
          ["A", "B"].map((markdown) =>
            docs
              .saveDraft(member, {
                id: node.id,
                baseRevisionId: revision(saved.node.revisionId),
                expectedGeneration: 1,
                markdown,
              })
              .pipe(Effect.either)
          ),
          { concurrency: "unbounded" }
        );
        expect(attempts.filter(Either.isRight)).toHaveLength(1);
        expect(attempts.filter(Either.isLeft)[0]?.left).toBeInstanceOf(
          DocumentConflict
        );
        expect(yield* docs.history(member, node.id)).toHaveLength(2);
        expect((yield* docs.read(member, node.id)).markdown).toBe(
          saved.markdown
        );
        const db = yield* Database;
        const [stored] = yield* Effect.promise(() =>
          db.select().from(fileNode).where(eq(fileNode.id, node.id))
        );
        expect(new TextDecoder().decode(stored?.name)).not.toContain("Roadmap");
      })
    ),
  30_000
);

test(
  "folder moves reject cycles and foreign parents; archive requires empty folder",
  () =>
    run(
      Effect.gen(function* () {
        const member = yield* seedOrganization("folders");
        const other = yield* seedOrganization("foreign");
        const docs = yield* Documents;
        const a = yield* docs.create(member, {
          parentId: null,
          name: "A",
          kind: "folder",
        });
        const b = yield* docs.create(member, {
          parentId: a.id,
          name: "B",
          kind: "folder",
        });
        const foreign = yield* docs.create(other, {
          parentId: null,
          name: "Foreign",
          kind: "folder",
        });
        const cycle = yield* docs
          .move(member, {
            id: a.id,
            parentId: b.id,
            name: "A",
            expectedVersion: 0,
          })
          .pipe(Effect.either);
        expect(Either.isLeft(cycle) && cycle.left).toBeInstanceOf(
          DocumentInvalid
        );
        const foreignMove = yield* docs
          .move(member, {
            id: a.id,
            parentId: foreign.id,
            name: "A",
            expectedVersion: 0,
          })
          .pipe(Effect.either);
        expect(Either.isLeft(foreignMove) && foreignMove.left).toBeInstanceOf(
          DocumentNotFound
        );
        expect(
          Either.isLeft(
            yield* docs
              .archive(member, { id: a.id, expectedVersion: 0 })
              .pipe(Effect.either)
          )
        ).toBe(true);
        yield* docs.archive(member, { id: b.id, expectedVersion: 0 });
        yield* docs.archive(member, { id: a.id, expectedVersion: 0 });
        expect(yield* docs.list(member)).toEqual([]);
        const archivedParent = yield* docs
          .create(member, {
            parentId: a.id,
            name: "Hidden child",
            kind: "file",
          })
          .pipe(Effect.either);
        expect(
          Either.isLeft(archivedParent) && archivedParent.left
        ).toBeInstanceOf(DocumentNotFound);
        const left = yield* docs.create(member, {
          parentId: null,
          name: "Left",
          kind: "folder",
        });
        const right = yield* docs.create(member, {
          parentId: null,
          name: "Right",
          kind: "folder",
        });
        const archivedMove = yield* docs
          .move(member, {
            id: left.id,
            parentId: a.id,
            name: "Left",
            expectedVersion: 0,
          })
          .pipe(Effect.either);
        expect(Either.isLeft(archivedMove) && archivedMove.left).toBeInstanceOf(
          DocumentNotFound
        );
        const moves = yield* Effect.all(
          [
            docs
              .move(member, {
                id: left.id,
                parentId: right.id,
                name: "Left",
                expectedVersion: 0,
              })
              .pipe(Effect.either),
            docs
              .move(member, {
                id: right.id,
                parentId: left.id,
                name: "Right",
                expectedVersion: 0,
              })
              .pipe(Effect.either),
          ],
          { concurrency: 2 }
        );
        expect(moves.filter(Either.isRight)).toHaveLength(1);
        expect(
          moves.filter(Either.isLeft).map(({ left: failure }) => failure._tag)
        ).toEqual(["DocumentInvalid"]);
      })
    ),
  30_000
);

test(
  "connected document metadata and content fail closed without provider access",
  () =>
    run(
      Effect.gen(function* () {
        const member = yield* seedOrganization("linked");
        const docs = yield* Documents;
        const db = yield* Database;
        const node = yield* docs.create(member, {
          parentId: null,
          name: "Canvas",
          kind: "file",
          markdown: "private remote",
        });
        yield* Effect.promise(() =>
          db.insert(documentBinding).values({
            documentId: node.id,
            organizationId: member.organizationId,
            provider: "slack",
            workspaceId: "chws_local",
            remoteWorkspaceId: "T1",
            remoteObjectId: "F1",
            connectionId: "C1",
            actorId: member.userId,
            baseRevisionId: node.revisionId,
          })
        );
        expect(yield* docs.list(member)).toEqual([]);
        expect(
          Either.isLeft(yield* docs.read(member, node.id).pipe(Effect.either))
        ).toBe(true);
        expect(
          Either.isLeft(
            yield* docs.history(member, node.id).pipe(Effect.either)
          )
        ).toBe(true);
        expect(
          Either.isLeft(
            yield* docs
              .saveDraft(member, {
                id: node.id,
                baseRevisionId: revision(node.revisionId),
                expectedGeneration: 0,
                markdown: "new",
              })
              .pipe(Effect.either)
          )
        ).toBe(true);
      })
    ),
  30_000
);

test(
  "failed object upload never creates a visible file or revision",
  () =>
    run(
      Effect.gen(function* () {
        const member = yield* seedOrganization("failed_upload");
        const docs = yield* Documents;
        const created = yield* docs
          .create(member, {
            parentId: null,
            name: "Failed",
            kind: "file",
            markdown: "must not appear",
          })
          .pipe(Effect.either);
        expect(Either.isLeft(created) && created.left._tag).toBe(
          "DocumentStorageFailed"
        );
        expect(yield* docs.list(member)).toEqual([]);
      }),
      (store) => ({
        ...store,
        put: () =>
          Effect.fail(
            new DocumentStorageFailed({ reason: "Injected upload failure" })
          ),
      })
    ),
  30_000
);

test(
  "historical reads protect drafts and restore creates a new conditional head",
  () =>
    run(
      Effect.gen(function* () {
        const member = yield* seedOrganization("history");
        const colleague = yield* seedMember(member.organizationId, "viewer");
        const docs = yield* Documents;
        const node = yield* docs.create(member, {
          parentId: null,
          name: "History",
          kind: "file",
          markdown: "original",
        });
        const changed = yield* docs.save(member, {
          id: node.id,
          expectedRevisionId: revision(node.revisionId),
          markdown: "changed",
        });
        const draft = yield* docs.saveDraft(member, {
          id: node.id,
          baseRevisionId: revision(changed.node.revisionId),
          expectedGeneration: 0,
          markdown: "private",
        });
        const privateRevision = revision(draft.draft?.revisionId ?? null);
        expect(
          (yield* docs.revision(member, node.id, privateRevision)).markdown
        ).toBe("private");
        const denied = yield* docs
          .revision(colleague, node.id, privateRevision)
          .pipe(Effect.either);
        expect(Either.isLeft(denied) && denied.left._tag).toBe(
          "DocumentNotFound"
        );
        const restored = yield* docs.restore(member, {
          id: node.id,
          revisionId: revision(node.revisionId),
          expectedRevisionId: revision(changed.node.revisionId),
          expectedGeneration: 1,
        });
        expect(restored.markdown).toBe("original");
        expect(restored.node.revisionId).not.toBe(node.revisionId);
        expect(
          (yield* docs.revision(
            member,
            node.id,
            revision(changed.node.revisionId)
          )).markdown
        ).toBe("changed");
        const stale = yield* docs
          .restore(member, {
            id: node.id,
            revisionId: revision(node.revisionId),
            expectedRevisionId: revision(changed.node.revisionId),
            expectedGeneration: 1,
          })
          .pipe(Effect.either);
        expect(Either.isLeft(stale) && stale.left._tag).toBe(
          "DocumentConflict"
        );
      })
    ),
  30_000
);

test(
  "database rejects revision pointers to another document",
  () =>
    run(
      Effect.gen(function* () {
        const member = yield* seedOrganization("references");
        const db = yield* Database;
        const docs = yield* Documents;
        const first = yield* docs.create(member, {
          parentId: null,
          name: "First",
          kind: "file",
          markdown: "first",
        });
        const second = yield* docs.create(member, {
          parentId: null,
          name: "Second",
          kind: "file",
          markdown: "second",
        });
        const attempt = (query: () => Promise<unknown>) =>
          Effect.tryPromise({ try: query, catch: () => "rejected" }).pipe(
            Effect.either
          );
        const wrongHead = yield* attempt(() =>
          db
            .update(fileNode)
            .set({ revisionId: second.revisionId })
            .where(eq(fileNode.id, first.id))
        );
        const wrongParent = yield* attempt(() =>
          db
            .update(documentRevision)
            .set({ parentRevisionId: second.revisionId })
            .where(eq(documentRevision.id, revision(first.revisionId)))
        );
        const wrongBase = yield* attempt(() =>
          db.insert(documentBinding).values({
            documentId: first.id,
            organizationId: member.organizationId,
            provider: "test",
            workspaceId: "local",
            remoteWorkspaceId: "remote",
            remoteObjectId: "wrong",
            connectionId: "connection",
            actorId: member.userId,
            baseRevisionId: second.revisionId,
          })
        );
        expect(Either.isLeft(wrongHead)).toBe(true);
        expect(Either.isLeft(wrongParent)).toBe(true);
        expect(Either.isLeft(wrongBase)).toBe(true);
        expect((yield* docs.read(member, first.id)).markdown).toBe("first");
      })
    ),
  30_000
);
