import { Database } from "@avazal/db/client";
import { makeBrandedId } from "@avazal/ids";
import {
  type CreateDocument,
  DocumentId,
  type SaveDocumentDraft,
} from "@avazal/schema/documents";
import type { Member } from "@avazal/schema/principal";
import { Clock, Effect, Layer } from "effect";
import { documentContent } from "./document-content";
import { documentHistory } from "./document-history";
import { Documents } from "./documents";
import { databaseCall, documentCodec } from "./repositories/document-codec";
import { makeDocumentRepository } from "./repository";
import { makeRevisionWrites } from "./revision-writes";
import { DocumentSourceAccess } from "./source-access";

export const DocumentsLive = Layer.effect(
  Documents,
  Effect.gen(function* () {
    const db = yield* Database;
    const codec = yield* documentCodec;
    const sourceAccess = yield* DocumentSourceAccess;
    const repo = makeDocumentRepository(db);
    const writes = makeRevisionWrites(db);
    const history = yield* documentHistory;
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
    const listNode = (member: Member, row: Parameters<typeof codec.node>[0]) =>
      Effect.gen(function* () {
        const binding = yield* databaseCall(() =>
          repo.binding(member.organizationId, row.id)
        );
        const available = binding
          ? yield* sourceAccess
              .check(member, binding)
              .pipe(
                Effect.match({ onFailure: () => false, onSuccess: () => true })
              )
          : true;
        if (!available) {
          return [];
        }
        return [yield* codec.node(row)];
      });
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
            Effect.forEach(rows, (row) => listNode(member, row), {
              concurrency: 8,
            })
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
      ...history,
    });
  })
);
