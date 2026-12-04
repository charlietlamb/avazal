import { expect, test } from "bun:test";
import { Database } from "@avazal/db/client";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto-memory-kms-live";
import {
  chatAccount,
  documentBinding,
  documentDraft,
  documentRevision,
  fileNode,
} from "@avazal/db/schema";
import { seedMember, seedOrganization } from "@avazal/db/testing/fixtures";
import { TestDatabase } from "@avazal/db/testing/test-database";
import {
  DocumentId,
  DocumentNotFound,
} from "@avazal/schema/documents/documents";
import { eq } from "drizzle-orm";
import { Effect, Layer, Stream } from "effect";
import { Documents } from "../src/documents";
import { DocumentsLive } from "../src/documents-live";
import { DocumentContentStore } from "../src/repositories/content-store";
import { documentCodec } from "../src/repositories/document-codec";
import { DocumentSourceAccess } from "../src/sources/source-access";
import { seedChatWorkspace } from "./testing";

const contentUnused = Layer.succeed(DocumentContentStore, {
  put: () => Effect.die("Unexpected content write"),
  get: () => Effect.die("Unexpected content read"),
  remove: () => Effect.die("Unexpected content removal"),
  revisionKeys: () => Stream.die("Unexpected content scan"),
});

test(
  "lists the whole eligible tree, rechecks bindings, and skips ineligible sources",
  () =>
    Effect.runPromise(
      Effect.gen(function* () {
        const member = yield* seedOrganization("document_list");
        const colleague = yield* seedMember(member.organizationId, "viewer");
        const stranger = yield* seedOrganization("other_org");
        const db = yield* Database;
        const codec = yield* documentCodec;
        const { organizationId, userId } = member;
        const workspaceId = "chws_list";
        const now = new Date(0);
        yield* seedChatWorkspace(organizationId, workspaceId);
        yield* seedChatWorkspace(organizationId, "chws_other");
        yield* Effect.promise(() =>
          db.insert(chatAccount).values(
            [member, colleague].map((viewer, index) => ({
              id: `chac_list_${index}`,
              organizationId,
              workspaceId,
              userId: viewer.userId,
              memberExternalId: `U${index}`,
              status: "active" as const,
              createdAt: now,
              updatedAt: now,
            }))
          )
        );
        const ids = Array.from({ length: 513 }, (_, index) =>
          DocumentId.make(`doc_${index}`)
        );
        const folderId = DocumentId.make("doc_folder");
        const names = yield* Effect.forEach(ids, (id) =>
          codec
            .sealName(organizationId, id, id)
            .pipe(Effect.map((name) => ({ id, name })))
        );
        const folderName = yield* codec.sealName(
          organizationId,
          folderId,
          "Folder"
        );
        yield* Effect.promise(() =>
          db.transaction(async (tx) => {
            await tx.insert(fileNode).values([
              {
                id: folderId,
                organizationId,
                name: folderName,
                kind: "folder",
                createdAt: now,
                updatedAt: now,
              },
              ...names.map((named, index) => ({
                ...named,
                organizationId,
                parentId: folderId,
                kind: "file" as const,
                revisionId: `drev_${index}`,
                createdAt: now,
                updatedAt: now,
                archivedAt: index === 5 ? now : null,
              })),
            ]);
            await tx.insert(documentRevision).values(
              ids.map((id, index) => ({
                id: `drev_${index}`,
                documentId: id,
                organizationId,
                actorId: userId,
                origin: "remote" as const,
                bytes: index === 0 || index === 1 ? 0 : 1,
                createdAt: now,
              }))
            );
            await tx.insert(documentBinding).values(
              ids.map((id, index) => ({
                documentId: id,
                organizationId,
                actorId: userId,
                provider: "slack",
                workspaceId: index === 3 ? "chws_other" : workspaceId,
                remoteWorkspaceId: "T1",
                remoteObjectId: `F${index}`,
                unavailableAt: index === 4 ? now : null,
              }))
            );
            await tx.insert(documentDraft).values({
              organizationId,
              documentId: "doc_1",
              authorId: userId,
              baseRevisionId: "drev_1",
              revisionId: "drev_1",
              generation: 1,
            });
          })
        );
        const checked: string[] = [];
        let denied = "doc_2";
        const access = Layer.succeed(DocumentSourceAccess, {
          check: (viewer, binding, revalidate) =>
            Effect.suspend(() => {
              expect(revalidate).toBe(true);
              checked.push(binding.documentId);
              return viewer.userId !== userId || binding.documentId === denied
                ? Effect.fail(new DocumentNotFound())
                : Effect.succeed({ canWrite: false, url: null });
            }),
        });
        yield* Effect.gen(function* () {
          const documents = yield* Documents;
          const nodes = yield* documents.list(member);
          expect(nodes.map(({ id }) => id).sort()).toEqual(
            [folderId, DocumentId.make("doc_1"), ...ids.slice(6)].sort()
          );
          expect(
            nodes.find(({ id }) => id === DocumentId.make("doc_1"))
          ).toMatchObject({
            parentId: folderId,
            source: { provider: "slack", conversationId: null, channel: null },
          });
          expect(checked.sort()).toEqual(
            ["doc_1", "doc_2", ...ids.slice(6)].sort()
          );
          denied = "doc_1";
          expect(
            (yield* documents.list(member)).map(({ id }) => id)
          ).not.toContain(denied);
          checked.length = 0;
          expect(
            (yield* documents.list(colleague)).map(({ id }) => id)
          ).toEqual([folderId]);
          expect(checked.sort()).toEqual(["doc_2", ...ids.slice(6)].sort());
          checked.length = 0;
          expect(yield* documents.list(stranger)).toEqual([]);
          yield* Effect.promise(() =>
            db
              .update(chatAccount)
              .set({ status: "revoked" })
              .where(eq(chatAccount.id, "chac_list_0"))
          );
          expect((yield* documents.list(member)).map(({ id }) => id)).toEqual([
            folderId,
          ]);
          expect(checked).toEqual([]);
        }).pipe(
          Effect.provide(
            DocumentsLive.pipe(
              Layer.provide(access),
              Layer.provide(contentUnused)
            )
          )
        );
      }).pipe(
        Effect.provide(
          WorkspaceCryptoMemoryKmsLive.pipe(Layer.provideMerge(TestDatabase))
        )
      )
    ),
  30_000
);
