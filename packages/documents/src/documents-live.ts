import { Database } from "@avazal/db/client";
import { makeBrandedId } from "@avazal/ids";
import {
  type CreateDocument,
  DocumentId,
  DocumentRevision,
  type SaveDocumentDraft,
} from "@avazal/schema/documents";
import type { Member } from "@avazal/schema/principal";
import { Clock, Effect, Layer, Schema } from "effect";
import { databaseCall, documentCodec } from "./document-codec";
import { documentContent } from "./document-content";
import { Documents } from "./documents";
import { makeDocumentRepository } from "./repository";
import { makeRevisionWrites } from "./revision-writes";

export const DocumentsLive = Layer.effect(
  Documents,
  Effect.gen(function* () {
    const db = yield* Database;
    const codec = yield* documentCodec;
    const repo = makeDocumentRepository(db);
    const writes = makeRevisionWrites(db);
    const { authorize, prepare, read } = yield* documentContent;
    const now = Clock.currentTimeMillis.pipe(Effect.map((ms) => new Date(ms)));
    const create = (member: Member, input: CreateDocument) =>
      Effect.gen(function* () {
        const id = yield* makeBrandedId(DocumentId, "doc");
        const time = yield* now;
        const revision =
          input.kind === "file"
            ? yield* prepare(member, id, input.markdown ?? "", null, "native")
            : null;
        const name = yield* codec.sealName(
          member.organizationId,
          id,
          input.name
        );
        const row = yield* databaseCall(() =>
          repo.create(
            {
              id,
              organizationId: member.organizationId,
              parentId: input.parentId,
              name,
              kind: input.kind,
              revisionId: revision?.id ?? null,
              createdAt: time,
              updatedAt: time,
            },
            revision
          )
        );
        return yield* codec.node(row);
      }).pipe(Effect.withSpan("Documents.create"));
    const saveDraft = (
      member: Member,
      input: SaveDocumentDraft,
      resolve = false
    ) =>
      Effect.gen(function* () {
        yield* authorize(member, input.id);
        yield* databaseCall(() => repo.node(member.organizationId, input.id));
        const revision = yield* prepare(
          member,
          input.id,
          input.markdown,
          input.baseRevisionId,
          "draft"
        );
        yield* databaseCall(() =>
          writes.draft(
            revision,
            input.baseRevisionId,
            input.expectedGeneration,
            resolve
          )
        );
        return yield* read(member, input.id);
      }).pipe(Effect.withSpan("Documents.saveDraft"));
    return Documents.of({
      read,
      create,
      saveDraft,
      resolveDraft: (member, input) =>
        saveDraft(member, input, true).pipe(
          Effect.withSpan("Documents.resolveDraft")
        ),
      list: (member) =>
        databaseCall(() => repo.list(member.organizationId)).pipe(
          Effect.flatMap((rows) =>
            Effect.forEach(rows, (row) =>
              authorize(
                member,
                Schema.decodeUnknownSync(DocumentId)(row.id)
              ).pipe(
                Effect.flatMap(() => codec.node(row)),
                Effect.map((node) => [node]),
                Effect.catchTag("DocumentNotFound", () => Effect.succeed([]))
              )
            )
          ),
          Effect.map((rows) => rows.flat()),
          Effect.withSpan("Documents.list")
        ),
      save: (member, input) =>
        Effect.gen(function* () {
          yield* authorize(member, input.id);
          yield* databaseCall(() => repo.node(member.organizationId, input.id));
          const revision = yield* prepare(
            member,
            input.id,
            input.markdown,
            input.expectedRevisionId,
            "native"
          );
          yield* databaseCall(() =>
            writes.save(revision, input.expectedRevisionId)
          );
          return yield* read(member, input.id);
        }).pipe(Effect.withSpan("Documents.save")),
      move: (member, input) =>
        Effect.gen(function* () {
          yield* authorize(member, input.id);
          const name = yield* codec.sealName(
            member.organizationId,
            input.id,
            input.name
          );
          const time = yield* now;
          const row = yield* databaseCall(() =>
            repo.move(
              member.organizationId,
              input.id,
              input.parentId,
              name,
              input.expectedVersion,
              time
            )
          );
          return yield* codec.node(row);
        }).pipe(Effect.withSpan("Documents.move")),
      archive: (member, input) =>
        Effect.gen(function* () {
          yield* authorize(member, input.id);
          const time = yield* now;
          yield* databaseCall(() =>
            repo.archive(
              member.organizationId,
              input.id,
              input.expectedVersion,
              time
            )
          );
        }).pipe(Effect.withSpan("Documents.archive")),
      history: (member, id) =>
        Effect.gen(function* () {
          yield* authorize(member, id);
          yield* databaseCall(() => repo.node(member.organizationId, id));
          const revisions = yield* databaseCall(() =>
            repo.history(member.organizationId, id)
          );
          return yield* Schema.decodeUnknown(Schema.Array(DocumentRevision))(
            revisions.map((row) => ({
              ...row,
              createdAt: row.createdAt.toISOString(),
            }))
          ).pipe(Effect.orDie);
        }).pipe(Effect.withSpan("Documents.history")),
    });
  })
);
