import { Database } from "@avazal/db/client";
import { makeBrandedId } from "@avazal/ids";
import {
  type CreateDocument,
  DocumentId,
  type SaveDocumentDraft,
} from "@avazal/schema/documents";
import type { Member } from "@avazal/schema/principal";
import { DateTime, Effect, Layer } from "effect";
import { documentContent } from "./document-content";
import { documentHistory } from "./document-history";
import { Documents } from "./documents";
import { databaseCall } from "./repositories/database-call";
import { documentCodec } from "./repositories/document-codec";
import { makeDocumentRepository } from "./repository";
import { type DraftMode, makeRevisionWrites } from "./revision-writes";
import { DocumentSourceAccess } from "./source-access";
import type { BindingRow } from "./sync-repository";

export const DocumentsLive = Layer.effect(
  Documents,
  Effect.gen(function* () {
    const db = yield* Database;
    const codec = yield* documentCodec;
    const sourceAccess = yield* DocumentSourceAccess;
    const repo = makeDocumentRepository(db);
    const writes = makeRevisionWrites(db);
    const history = yield* documentHistory;
    const { authorize, prepare, read, readAs } = yield* documentContent;
    const create = (member: Member, input: CreateDocument) =>
      Effect.gen(function* () {
        const id = yield* makeBrandedId(DocumentId, "doc");
        const time = yield* DateTime.nowAsDate;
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
      mode: DraftMode = "edit"
    ) =>
      Effect.gen(function* () {
        const source = yield* authorize(member, input.id);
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
            mode
          )
        );
        return yield* readAs(member, input.id, source);
      }).pipe(Effect.withSpan("Documents.saveDraft"));
    const visible = (member: Member, binding: BindingRow | undefined) =>
      binding
        ? sourceAccess.check(member, binding).pipe(
            Effect.tapError((error) =>
              error._tag === "DocumentNotFound"
                ? Effect.void
                : Effect.logWarning("Connected document hidden from list").pipe(
                    Effect.annotateLogs({
                      documentId: binding.documentId,
                      reason: error._tag,
                    })
                  )
            ),
            Effect.match({ onFailure: () => false, onSuccess: () => true })
          )
        : Effect.succeed(true);
    const list = (member: Member) =>
      Effect.gen(function* () {
        const [rows, bindings] = yield* Effect.all(
          [
            databaseCall(() => repo.list(member.organizationId)),
            databaseCall(() => repo.bindings(member.organizationId)),
          ],
          { concurrency: 2 }
        );
        const byDocument = new Map(
          bindings.map((binding) => [binding.documentId, binding])
        );
        const nodes = yield* Effect.forEach(
          rows,
          (row) =>
            Effect.flatMap(visible(member, byDocument.get(row.id)), (shown) =>
              shown
                ? Effect.map(codec.node(row), (node) => [node])
                : Effect.succeed([])
            ),
          { concurrency: 8 }
        );
        return nodes.flat();
      }).pipe(Effect.withSpan("Documents.list"));
    return Documents.of({
      read,
      create,
      saveDraft,
      resolveDraft: (member, input) =>
        saveDraft(member, input, "resolve").pipe(
          Effect.withSpan("Documents.resolveDraft")
        ),
      list,
      save: (member, input) =>
        Effect.gen(function* () {
          const source = yield* authorize(member, input.id);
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
          return yield* readAs(member, input.id, source);
        }).pipe(Effect.withSpan("Documents.save")),
      move: (member, input) =>
        Effect.gen(function* () {
          yield* authorize(member, input.id);
          const name = yield* codec.sealName(
            member.organizationId,
            input.id,
            input.name
          );
          const time = yield* DateTime.nowAsDate;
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
          const time = yield* DateTime.nowAsDate;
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
