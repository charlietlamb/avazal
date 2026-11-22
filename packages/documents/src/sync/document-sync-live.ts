import { Database } from "@avazal/db/client";
import {
  DocumentId,
  DocumentInvalid,
  DocumentNotFound,
  DocumentOperationId,
} from "@avazal/schema/documents/documents";
import {
  DocumentOperation,
  type DocumentSourceRef,
  type PublishDocument,
} from "@avazal/schema/documents/sync";
import { makeBrandedId } from "@avazal/schema/ids/make-id";
import type { Member } from "@avazal/schema/principal";
import { DateTime, Effect, Layer, Schema } from "effect";
import { documentContent } from "../document-content";
import { Documents } from "../documents";
import { makeOperationRepository } from "../operations/operation-repository";
import { publishWorker } from "../publish/publish-worker";
import { databaseCall } from "../repositories/database-call";
import { documentCodec } from "../repositories/document-codec";
import { DocumentProviders } from "../sources/document-providers";
import { DocumentSourceAccess } from "../sources/source-access";
import { documentRefresh } from "./document-refresh";
import { DocumentSync } from "./document-sync";
import { DocumentWake } from "./document-wake";
import { dueIn } from "./due-in";
import { revisionSweep } from "./revision-sweep";
import {
  makeSyncRepository,
  type OperationRow,
  REFRESH_AFTER_MS,
} from "./sync-repository";

const SWEEP_AGE_MS = 60 * 60 * 1000;

const operationView = (op: OperationRow) =>
  Schema.decodeUnknownSync(DocumentOperation)({
    ...op,
    updatedAt: op.updatedAt.toISOString(),
  });
export const DocumentSyncLive = Layer.effect(
  DocumentSync,
  Effect.gen(function* () {
    const db = yield* Database;
    const docs = yield* Documents;
    const providers = yield* DocumentProviders;
    const access = yield* DocumentSourceAccess;
    const { prepare } = yield* documentContent;
    const codec = yield* documentCodec;
    const sync = makeSyncRepository(db);
    const process = yield* publishWorker;
    const ops = makeOperationRepository(db);
    const { refresh, refreshBinding } = yield* documentRefresh;
    const sweep = yield* revisionSweep;
    const wake = yield* DocumentWake;
    return DocumentSync.of({
      refresh,
      sweepRevisions: () =>
        DateTime.nowAsDate.pipe(
          Effect.map((now) => new Date(now.getTime() - SWEEP_AGE_MS)),
          Effect.flatMap(sweep)
        ),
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
          return yield* databaseCall(() => sync.nextStaleAt()).pipe(
            Effect.flatMap((at) => dueIn(at, REFRESH_AFTER_MS))
          );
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
          yield* wake.refresh.nudge;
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
          yield* wake.operations.nudge;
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
          if (due.length > 0) {
            yield* wake.refresh.nudge;
          }
          return yield* databaseCall(() => ops.nextDueAt()).pipe(
            Effect.flatMap((at) => dueIn(at))
          );
        }).pipe(Effect.withSpan("DocumentSync.recover")),
    });
  })
);
