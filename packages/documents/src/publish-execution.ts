import { Database } from "@avazal/db/client";
import {
  DocumentBodyWrite,
  DocumentSnapshot,
  DocumentSourceStep,
} from "@avazal/schema/document-sync";
import { DocumentId, DocumentStorageFailed } from "@avazal/schema/documents";
import type { Member } from "@avazal/schema/principal";
import { Clock, Effect, Schema } from "effect";
import { documentContent } from "./document-content";
import { DocumentProviders, DocumentWriteRejected } from "./document-providers";
import { makeOperationRepository } from "./operation-repository";
import { DocumentContentStore } from "./repositories/content-store";
import { databaseCall } from "./repositories/document-codec";
import { makeDocumentRepository } from "./repository";
import type { BindingRow, OperationRow } from "./sync-repository";

const MAX_ATTEMPTS = 3;
const StoredPlan = Schema.parseJson(
  Schema.Struct({
    expected: DocumentSnapshot,
    steps: Schema.Array(DocumentSourceStep),
  })
);
export const publishExecution = Effect.gen(function* () {
  const db = yield* Database;
  const providers = yield* DocumentProviders;
  const content = yield* DocumentContentStore;
  const { prepare } = yield* documentContent;
  const repo = makeDocumentRepository(db);
  const ops = makeOperationRepository(db);
  const now = Clock.currentTimeMillis.pipe(Effect.map((ms) => new Date(ms)));
  const mark = (op: OperationRow, state: string) =>
    Effect.flatMap(now, (time) =>
      databaseCall(() => ops.mark(op, state, time))
    );
  const settle = (
    actor: Member,
    op: OperationRow,
    snapshot: typeof DocumentSnapshot.Type,
    outcome: "verified" | "conflict" = "verified"
  ) =>
    Effect.gen(function* () {
      const revision = yield* prepare(
        actor,
        Schema.decodeUnknownSync(DocumentId)(op.documentId),
        snapshot.markdown,
        op.baseRevisionId,
        "remote"
      );
      const time = yield* now;
      yield* databaseCall(() => ops.finish(op, revision, time, outcome));
    });
  const dispatch = (
    actor: Member,
    binding: BindingRow,
    op: OperationRow,
    step: typeof DocumentSourceStep.Type,
    index: number
  ) =>
    databaseCall(() => repo.node(op.organizationId, op.documentId)).pipe(
      Effect.catchTag(
        "DocumentNotFound",
        () =>
          new DocumentWriteRejected({
            reason: "Document was archived before dispatch",
          })
      ),
      Effect.flatMap(() => providers.applyStep(actor, binding, step)),
      Effect.as(true),
      Effect.catchTag("DocumentWriteRejected", () =>
        mark(op, index === 0 ? "failed" : "unknown").pipe(Effect.as(false))
      )
    );
  const apply = (
    actor: Member,
    binding: BindingRow,
    op: OperationRow,
    plan: typeof StoredPlan.Type
  ) =>
    Effect.gen(function* () {
      const planKey = `org/${op.organizationId}/documents/${op.documentId}/operations/${op.id}/plan.enc`;
      const encoded = yield* Schema.encode(StoredPlan)(plan).pipe(Effect.orDie);
      yield* content.put(op.organizationId, planKey, encoded);
      const plannedAt = yield* now;
      yield* databaseCall(() => ops.plan(op, planKey, plannedAt));
      yield* Effect.gen(function* () {
        for (const [index, step] of plan.steps.entries()) {
          const current = yield* databaseCall(() => ops.get(op.id));
          if (current.fence !== op.fence || current.state !== "applying") {
            return;
          }
          if (!(yield* dispatch(actor, binding, op, step, index))) {
            return;
          }
          const appliedAt = yield* now;
          yield* databaseCall(() => ops.step(op, index + 1, appliedAt));
        }
        const result = yield* providers.verify(actor, binding, plan.expected);
        if (result.matches) {
          yield* settle(actor, op, result.snapshot);
        } else {
          yield* settle(actor, op, result.snapshot, "conflict");
        }
      }).pipe(
        Effect.tapErrorCause((cause) =>
          Effect.logWarning("Document publish outcome unknown", cause).pipe(
            Effect.annotateLogs({ operationId: op.id })
          )
        ),
        Effect.catchAll(() => Effect.asVoid(mark(op, "unknown")))
      );
    });
  const execute = (actor: Member, binding: BindingRow, op: OperationRow) =>
    Effect.gen(function* () {
      const baseRow = yield* databaseCall(() =>
        repo.revision(op.organizationId, op.documentId, op.baseRevisionId)
      );
      const localRow = yield* databaseCall(() =>
        repo.revision(op.organizationId, op.documentId, op.revisionId)
      );
      const baseMarkdown = yield* content.get(baseRow.objectKey);
      const localMarkdown = yield* content.get(localRow.objectKey);
      const remote = yield* providers.read(actor, binding);
      const expected = { title: remote.title, markdown: localMarkdown };
      const plan = yield* providers.plan(actor, binding, {
        base: { title: remote.title, markdown: baseMarkdown },
        local: expected,
        bodyWrite: Schema.decodeUnknownSync(DocumentBodyWrite)(op.bodyWrite),
      });
      switch (plan._tag) {
        case "Conflict":
          return yield* settle(actor, op, plan.remote, "conflict");
        case "Unsupported":
          yield* Effect.logWarning("Document publish unsupported").pipe(
            Effect.annotateLogs({ operationId: op.id, reason: plan.reason })
          );
          return yield* Effect.asVoid(mark(op, "failed"));
        case "Unchanged":
          return yield* settle(actor, op, plan.remote);
        case "Ready":
          return yield* apply(actor, binding, op, {
            expected,
            steps: plan.steps,
          });
        default:
          return plan satisfies never;
      }
    }).pipe(
      Effect.tapErrorCause((cause) =>
        Effect.logWarning("Document publish failed", cause).pipe(
          Effect.annotateLogs({ operationId: op.id })
        )
      ),
      Effect.catchAll(() =>
        databaseCall(() => ops.get(op.id)).pipe(
          Effect.flatMap((current) =>
            Effect.asVoid(mark(op, current.planKey ? "unknown" : "failed"))
          )
        )
      ),
      Effect.onInterrupt(() => mark(op, "unknown").pipe(Effect.ignore))
    );
  const retry = (op: OperationRow) =>
    mark(op, op.attempts >= MAX_ATTEMPTS ? "failed" : "queued");
  const untouched = (
    actor: Member,
    binding: BindingRow,
    op: OperationRow,
    title: string
  ) =>
    databaseCall(() =>
      repo.revision(op.organizationId, op.documentId, op.baseRevisionId)
    ).pipe(
      Effect.flatMap((row) => content.get(row.objectKey)),
      Effect.flatMap((markdown) =>
        providers.verify(actor, binding, { title, markdown })
      ),
      Effect.map((result) => result.matches)
    );
  const reconcile = (actor: Member, binding: BindingRow, op: OperationRow) =>
    Effect.gen(function* () {
      if (!op.planKey) {
        yield* retry(op);
        return;
      }
      const plan = yield* content.get(op.planKey).pipe(
        Effect.flatMap((value) =>
          Schema.decodeUnknown(StoredPlan)(value).pipe(
            Effect.mapError(
              () =>
                new DocumentStorageFailed({
                  reason: "Saved publish plan could not be decoded",
                })
            )
          )
        )
      );
      if (yield* untouched(actor, binding, op, plan.expected.title)) {
        yield* retry(op);
        return;
      }
      if (
        plan.steps.slice(op.nextStep).some((step) => step._tag === "Append")
      ) {
        yield* mark(op, "unknown");
        return;
      }
      const result = yield* providers.verify(actor, binding, plan.expected);
      if (result.matches) {
        yield* settle(actor, op, result.snapshot);
      } else {
        yield* mark(op, "unknown");
      }
    });
  return { execute, reconcile, mark, ops };
});
