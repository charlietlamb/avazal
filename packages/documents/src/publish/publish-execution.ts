import { Database } from "@avazal/db/client";
import {
  DocumentId,
  DocumentStorageFailed,
} from "@avazal/schema/documents/documents";
import {
  DocumentSnapshot,
  DocumentSourceStep,
} from "@avazal/schema/documents/sync";
import type { Member } from "@avazal/schema/principal";
import { DateTime, Effect, Schema } from "effect";
import { documentContent } from "../document-content";
import { makeOperationRepository } from "../operations/operation-repository";
import type { MarkState, SettleState } from "../operations/operation-states";
import {
  DocumentContentStore,
  planObjectKey,
} from "../repositories/content-store";
import { databaseCall } from "../repositories/database-call";
import { makeDocumentRepository } from "../repository";
import {
  DocumentProviders,
  DocumentWriteRejected,
} from "../sources/document-providers";
import type { BindingRow, OperationRow } from "../sync/sync-repository";

const MAX_ATTEMPTS = 3;
const StoredPlan = Schema.parseJson(
  Schema.Struct({
    expected: DocumentSnapshot,
    steps: Schema.Array(DocumentSourceStep),
    merged: Schema.optional(Schema.Boolean),
    alternative: Schema.optional(DocumentSnapshot),
  })
);
type Settled = Pick<typeof StoredPlan.Type, "merged" | "alternative">;
export const publishExecution = Effect.gen(function* () {
  const db = yield* Database;
  const providers = yield* DocumentProviders;
  const content = yield* DocumentContentStore;
  const { prepare, revisionMarkdown } = yield* documentContent;
  const repo = makeDocumentRepository(db);
  const ops = makeOperationRepository(db);
  const mark = (op: OperationRow, state: MarkState) =>
    Effect.flatMap(DateTime.nowAsDate, (time) =>
      databaseCall(() => ops.mark(op, state, time))
    );
  const settle = (
    actor: Member,
    op: OperationRow,
    snapshot: typeof DocumentSnapshot.Type,
    outcome: SettleState = "verified",
    { merged = false, alternative }: Settled = {}
  ) =>
    Effect.gen(function* () {
      const id = Schema.decodeUnknownSync(DocumentId)(op.documentId);
      const revision = yield* prepare(
        actor,
        id,
        snapshot.markdown,
        op.baseRevisionId,
        "remote"
      );
      const replaced =
        alternative === undefined
          ? undefined
          : yield* prepare(
              actor,
              id,
              alternative.markdown,
              op.baseRevisionId,
              "remote"
            );
      const time = yield* DateTime.nowAsDate;
      yield* databaseCall(() =>
        ops.finish(op, revision, time, outcome, { rebase: !merged, replaced })
      );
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
      Effect.tapErrorTag("DocumentWriteRejected", (error) =>
        Effect.logWarning("Document publish step rejected").pipe(
          Effect.annotateLogs({
            operationId: op.id,
            step: index,
            reason: error.reason,
          })
        )
      ),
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
      const planKey = planObjectKey(op);
      const encoded = yield* Schema.encode(StoredPlan)(plan).pipe(Effect.orDie);
      yield* content.put(op.organizationId, planKey, encoded);
      const plannedAt = yield* DateTime.nowAsDate;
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
          const appliedAt = yield* DateTime.nowAsDate;
          yield* databaseCall(() => ops.step(op, index + 1, appliedAt));
        }
        const result = yield* providers.verify(actor, binding, plan.expected);
        if (result.matches) {
          yield* settle(actor, op, result.snapshot, "verified", plan);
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
      const [baseMarkdown, localMarkdown, remote] = yield* Effect.all(
        [
          revisionMarkdown(op.organizationId, op.documentId, op.baseRevisionId),
          revisionMarkdown(op.organizationId, op.documentId, op.revisionId),
          providers.read(actor, binding),
        ],
        { concurrency: "unbounded" }
      );
      const expected = { title: remote.title, markdown: localMarkdown };
      const plan = yield* providers.plan(actor, binding, {
        base: { title: remote.title, markdown: baseMarkdown },
        local: expected,
        bodyWrite: op.bodyWrite,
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
            expected: plan.expected ?? expected,
            steps: plan.steps,
            merged:
              plan.expected !== undefined &&
              plan.expected.markdown !== localMarkdown,
            ...(plan.overwritten && plan.alternative
              ? { alternative: plan.alternative }
              : {}),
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
    revisionMarkdown(op.organizationId, op.documentId, op.baseRevisionId).pipe(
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
        yield* settle(actor, op, result.snapshot, "verified", plan);
      } else {
        yield* mark(op, "unknown");
      }
    });
  return { execute, reconcile, mark };
});
