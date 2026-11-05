import { Membership } from "@avazal/auth/membership";
import { Database } from "@avazal/db/client";
import { makeBrandedId } from "@avazal/ids";
import {
  DocumentOperation,
  type DocumentSourceRef,
  type PublishDocument,
} from "@avazal/schema/document-sync";
import {
  DocumentId,
  DocumentInvalid,
  DocumentNotFound,
  DocumentOperationId,
  type DocumentId as Id,
} from "@avazal/schema/documents";
import { type Member, OrganizationId, UserId } from "@avazal/schema/principal";
import { DateTime, Effect, Layer, Option, Schema } from "effect";
import { documentContent, sourceOf } from "./document-content";
import { DocumentProviders } from "./document-providers";
import { DocumentSync } from "./document-sync";
import { Documents } from "./documents";
import { makeOperationRepository } from "./operation-repository";
import { publishWorker } from "./publish-worker";
import { databaseCall } from "./repositories/database-call";
import { documentCodec } from "./repositories/document-codec";
import { DocumentSourceAccess } from "./source-access";
import {
  type BindingRow,
  makeSyncRepository,
  type OperationRow,
} from "./sync-repository";

const operationView = (op: OperationRow) =>
  Schema.decodeUnknownSync(DocumentOperation)({
    ...op,
    updatedAt: op.updatedAt.toISOString(),
  });
export const DocumentSyncLive = Layer.effect(
  DocumentSync,
  Effect.gen(function* () {
    const db = yield* Database;
    const members = yield* Membership;
    const docs = yield* Documents;
    const providers = yield* DocumentProviders;
    const access = yield* DocumentSourceAccess;
    const { prepare, readAs, revisionMarkdown } = yield* documentContent;
    const codec = yield* documentCodec;
    const sync = makeSyncRepository(db);
    const process = yield* publishWorker;
    const ops = makeOperationRepository(db);
    const refresh = (member: Member, id: Id) =>
      Effect.gen(function* () {
        const binding = yield* databaseCall(() =>
          sync.binding(member.organizationId, id)
        );
        const permission = yield* access.check(member, binding);
        const remote = yield* providers.read(member, binding);
        const base = binding.baseRevisionId
          ? yield* revisionMarkdown(
              member.organizationId,
              id,
              binding.baseRevisionId
            )
          : null;
        const revision =
          base === remote.markdown
            ? null
            : yield* prepare(
                member,
                id,
                remote.markdown,
                binding.baseRevisionId,
                "remote"
              );
        const time = yield* DateTime.nowAsDate;
        yield* databaseCall(() => sync.import(binding, revision, time));
        return yield* readAs(member, id, sourceOf(binding, permission));
      }).pipe(Effect.withSpan("DocumentSync.refresh"));
    const refreshBinding = (binding: BindingRow) =>
      Effect.gen(function* () {
        const member = yield* members.lookup(
          UserId.make(binding.actorId),
          OrganizationId.make(binding.organizationId)
        );
        if (Option.isNone(member)) {
          const time = yield* DateTime.nowAsDate;
          yield* databaseCall(() => sync.unavailable(binding, time));
          return;
        }
        yield* refresh(
          member.value,
          Schema.decodeUnknownSync(DocumentId)(binding.documentId)
        );
      }).pipe(
        Effect.tapErrorCause((cause) =>
          Effect.logWarning("Document refresh failed", cause).pipe(
            Effect.annotateLogs({
              documentId: binding.documentId,
              workspaceId: binding.workspaceId,
            })
          )
        ),
        Effect.catchAll(() =>
          Effect.gen(function* () {
            const time = yield* DateTime.nowAsDate;
            yield* databaseCall(() => sync.unavailable(binding, time));
          })
        )
      );
    return DocumentSync.of({
      refresh,
      process,
      refreshSource: (workspaceId, remoteObjectId) =>
        databaseCall(() => sync.forSource(workspaceId, remoteObjectId)).pipe(
          Effect.flatMap((bindings) =>
            Effect.forEach(bindings, refreshBinding, {
              discard: true,
              concurrency: 2,
            })
          ),
          Effect.withSpan("DocumentSync.refreshSource")
        ),
      refreshAll: () =>
        Effect.gen(function* () {
          const time = yield* DateTime.nowAsDate;
          const bindings = yield* databaseCall(() => sync.stale(time));
          yield* Effect.forEach(bindings, refreshBinding, {
            discard: true,
            concurrency: 2,
          });
        }).pipe(Effect.withSpan("DocumentSync.refreshAll")),
      connect: (member: Member, source: DocumentSourceRef) =>
        Effect.gen(function* () {
          const existing = yield* databaseCall(() =>
            sync.find(member.organizationId, source)
          );
          if (existing) {
            return yield* docs.read(
              member,
              Schema.decodeUnknownSync(DocumentId)(existing.documentId)
            );
          }
          const snapshot = yield* providers.read(member, source);
          const id = yield* makeBrandedId(DocumentId, "doc");
          const revision = yield* prepare(
            member,
            id,
            snapshot.markdown,
            null,
            "remote"
          );
          const name = yield* codec.sealName(
            member.organizationId,
            id,
            snapshot.title || "Untitled canvas"
          );
          const actualId = yield* databaseCall(() =>
            sync.connect(
              {
                id,
                organizationId: member.organizationId,
                parentId: null,
                name,
                kind: "file",
                revisionId: revision.id,
                createdAt: revision.createdAt,
                updatedAt: revision.createdAt,
              },
              revision,
              source
            )
          );
          return yield* docs.read(
            member,
            Schema.decodeUnknownSync(DocumentId)(actualId)
          );
        }).pipe(Effect.withSpan("DocumentSync.connect")),
      publish: (member: Member, input: PublishDocument) =>
        Effect.gen(function* () {
          const binding = yield* databaseCall(() =>
            sync.binding(member.organizationId, input.id)
          );
          const permission = yield* access.check(member, binding);
          if (!permission.canWrite) {
            return yield* new DocumentInvalid({
              reason: "This source does not allow publishing",
            });
          }
          const operationId = yield* makeBrandedId(DocumentOperationId, "dop");
          const time = yield* DateTime.nowAsDate;
          const op = yield* databaseCall(() =>
            ops.freeze(
              member.organizationId,
              input.id,
              member.userId,
              operationId,
              input.idempotencyKey,
              input.expectedGeneration,
              input.bodyWrite,
              time
            )
          );
          return operationView(op);
        }).pipe(Effect.withSpan("DocumentSync.publish")),
      operation: (member, id, operationId) =>
        Effect.gen(function* () {
          const binding = yield* databaseCall(() =>
            sync.binding(member.organizationId, id)
          );
          yield* access.check(member, binding);
          const op = yield* databaseCall(() => ops.get(operationId));
          if (
            op.organizationId !== member.organizationId ||
            op.documentId !== id ||
            op.actorId !== member.userId
          ) {
            return yield* new DocumentNotFound();
          }
          return operationView(op);
        }).pipe(Effect.withSpan("DocumentSync.operation")),
      recover: () =>
        Effect.gen(function* () {
          const time = yield* DateTime.nowAsDate;
          const due = yield* databaseCall(() => ops.due(time));
          yield* Effect.forEach(
            due,
            (op) =>
              process(
                Schema.decodeUnknownSync(DocumentOperationId)(op.id)
              ).pipe(
                Effect.catchAllCause((cause) =>
                  Effect.logWarning(
                    "Document operation requires reconciliation",
                    cause
                  ).pipe(Effect.annotateLogs({ operationId: op.id }))
                )
              ),
            { discard: true }
          );
        }).pipe(Effect.withSpan("DocumentSync.recover")),
    });
  })
);
