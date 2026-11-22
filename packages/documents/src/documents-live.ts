import { Database } from "@avazal/db/client";
import { ConversationId } from "@avazal/schema/chat/ids";
import {
  type CreateDocument,
  DocumentId,
  type SaveDocumentDraft,
} from "@avazal/schema/documents/documents";
import { makeBrandedId } from "@avazal/schema/ids/make-id";
import type { Member } from "@avazal/schema/principal";
import { DateTime, Effect, Layer, Schema } from "effect";
import { documentContent } from "./document-content";
import { Documents } from "./documents";
import { databaseCall } from "./repositories/database-call";
import { documentCodec } from "./repositories/document-codec";
import { makeDocumentRepository } from "./repository";
import { sourceVisibility } from "./sources/source-visibility";
import { documentHistory } from "./sync/document-history";
import { type DraftMode, makeRevisionWrites } from "./sync/revision-writes";

const isConversationId = Schema.is(ConversationId);

export const DocumentsLive = Layer.effect(
  Documents,
  Effect.gen(function* () {
    const db = yield* Database;
    const codec = yield* documentCodec;
    const visibility = yield* sourceVisibility;
    const repo = makeDocumentRepository(db);
    const writes = makeRevisionWrites(db);
    const history = yield* documentHistory;
    const { authorize, discardIfRefused, prepare, read, readAs } =
      yield* documentContent;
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
        const row = yield* discardIfRefused(revision)(
          databaseCall(() =>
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
        yield* discardIfRefused(revision)(
          databaseCall(() =>
            writes.draft(
              revision,
              input.baseRevisionId,
              input.expectedGeneration,
              mode
            )
          )
        );
        return yield* readAs(member, input.id, source);
      }).pipe(Effect.withSpan("Documents.saveDraft"));
    const list = (member: Member) =>
      Effect.gen(function* () {
        const t0 = Date.now();
        const [rows, bindings, blank] = yield* Effect.all(
          [
            databaseCall(() => repo.list(member.organizationId)),
            databaseCall(() => repo.bindings(member.organizationId)),
            databaseCall(() =>
              repo.blank(member.organizationId, member.userId)
            ),
          ],
          { concurrency: 3 }
        );
        const bound = new Set(bindings.map((binding) => binding.documentId));
        const filled = bindings.filter(
          (binding) => !blank.has(binding.documentId)
        );
        const t1 = Date.now();
        const shown = new Map(
          (yield* visibility.visible(member, filled)).map((binding) => [
            binding.documentId,
            {
              provider: binding.provider,
              conversationId: isConversationId(binding.conversationId)
                ? binding.conversationId
                : null,
              channel: null,
            },
          ])
        );
        const t2 = Date.now();
        require("node:fs").appendFileSync("/tmp/probe-server.log", ["PROBE list db", t1 - t0, "visible", t2 - t1, "bindings", filled.length].join(" ") + "\n");
        return yield* Effect.forEach(
          rows.filter((row) => !bound.has(row.id) || shown.has(row.id)),
          (row) =>
            codec.node(row).pipe(
              Effect.map((node) => {
                const source = shown.get(row.id);
                return source === undefined ? node : { ...node, source };
              })
            ),
          { concurrency: 8 }
        );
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
          yield* discardIfRefused(revision)(
            databaseCall(() => writes.save(revision, input.expectedRevisionId))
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
