import { expect, test } from "bun:test";
import type { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto-memory-kms-live";
import {
  chatAccount,
  chatConversation,
  documentBinding,
} from "@avazal/db/schema";
import { seedOrganization } from "@avazal/db/testing/fixtures";
import { TestDatabase } from "@avazal/db/testing/test-database";
import {
  type DocumentId,
  DocumentNotFound,
} from "@avazal/schema/documents/documents";
import type { Member } from "@avazal/schema/principal";
import { objectUrl } from "@avazal/schema/refs/parsers/avazal";
import { Effect, Either, Layer } from "effect";
import { Documents } from "../src/documents";
import { DocumentsLive } from "../src/documents-live";
import { makeDocumentObjectKind } from "../src/repositories/document-object-kind";
import { DocumentSourceAccess } from "../src/sources/source-access";
import { seedChatWorkspace, TestDocumentContentStore } from "./testing";

let providerAllows = false;

const ProviderAccess = Layer.succeed(DocumentSourceAccess, {
  check: () =>
    providerAllows
      ? Effect.succeed({ canWrite: true, url: null })
      : Effect.fail(new DocumentNotFound()),
});

const run = <A, E>(
  program: Effect.Effect<
    A,
    E,
    Documents | Database | SealedTables | DocumentSourceAccess
  >
) =>
  Effect.runPromise(
    program.pipe(
      Effect.provide(
        DocumentsLive.pipe(
          Layer.provide(TestDocumentContentStore),
          Layer.provideMerge(ProviderAccess)
        )
      ),
      Effect.provide(
        WorkspaceCryptoMemoryKmsLive.pipe(Layer.provideMerge(TestDatabase))
      )
    )
  );

test(
  "document refs search and resolve native files for their organization only",
  () =>
    run(
      Effect.gen(function* () {
        const member = yield* seedOrganization("refs");
        const stranger = yield* seedOrganization("elsewhere");
        const docs = yield* Documents;
        const kind = yield* makeDocumentObjectKind;
        const file = yield* docs.create(member, {
          parentId: null,
          name: "Roadmap",
          kind: "file",
          markdown: "# Plan",
        });
        yield* docs.create(member, {
          parentId: null,
          name: "Roadmaps",
          kind: "folder",
        });
        expect(yield* kind.search(member, "road", 10)).toEqual([file.id]);
        expect(yield* kind.search(stranger, "road", 10)).toEqual([]);
        const ref = {
          _tag: "Avazal",
          id: file.id,
          message: null,
          thread: null,
        } as const;
        const resolved = yield* kind.resolve(member, [ref]);
        expect([...resolved.values()]).toEqual([
          {
            _tag: "Document",
            id: file.id,
            url: objectUrl(file.id),
            title: "Roadmap",
            source: "avazal",
          },
        ]);
        expect((yield* kind.resolve(stranger, [ref])).size).toBe(0);
      })
    ),
  30_000
);

const seedCanvas = (member: Member) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const docs = yield* Documents;
    const workspaceId = "chws_visible";
    const conversationId = "chcv_visible";
    yield* seedChatWorkspace(member.organizationId, workspaceId);
    const node = yield* docs.create(member, {
      parentId: null,
      name: "Launch canvas",
      kind: "file",
      markdown: "# Launch",
    });
    yield* Effect.promise(async () => {
      await db.insert(chatAccount).values({
        id: "chac_visible",
        organizationId: member.organizationId,
        workspaceId,
        userId: member.userId,
        memberExternalId: "U1",
        status: "active",
        createdAt: new Date(0),
        updatedAt: new Date(0),
      });
      await db.insert(chatConversation).values({
        id: conversationId,
        organizationId: member.organizationId,
        workspaceId,
        externalId: "C1",
        kind: "channel",
        properties: new Uint8Array(),
        syncedAt: new Date(0),
      });
      await db.insert(documentBinding).values({
        documentId: node.id,
        organizationId: member.organizationId,
        provider: "slack",
        workspaceId,
        conversationId,
        remoteWorkspaceId: `T${workspaceId}`,
        remoteObjectId: "F1",
        actorId: member.userId,
        baseRevisionId: node.revisionId,
      });
    });
    return node.id;
  });

const sightings = (member: Member, id: DocumentId) =>
  Effect.gen(function* () {
    const docs = yield* Documents;
    const kind = yield* makeDocumentObjectKind;
    const ref = {
      _tag: "Avazal",
      id,
      message: null,
      thread: null,
    } as const;
    return {
      list: (yield* docs.list(member)).length,
      read: Either.isRight(yield* Effect.either(docs.read(member, id))),
      search: (yield* kind.search(member, "launch", 10)).length,
      resolve: (yield* kind.resolve(member, [ref])).size,
    };
  });

test(
  "refs and Documents apply one visibility rule to a connected canvas",
  () =>
    run(
      Effect.gen(function* () {
        const member = yield* seedOrganization("visibility");
        const id = yield* seedCanvas(member);

        providerAllows = false;
        const providerRefuses = yield* sightings(member, id);
        providerAllows = true;
        const providerAllowsOutsideConversation = yield* sightings(member, id);

        expect({ providerRefuses, providerAllowsOutsideConversation }).toEqual({
          providerRefuses: { list: 0, read: false, search: 0, resolve: 0 },
          providerAllowsOutsideConversation: {
            list: 1,
            read: true,
            search: 1,
            resolve: 1,
          },
        });
      })
    ),
  30_000
);
