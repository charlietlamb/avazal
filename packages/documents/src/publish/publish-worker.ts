import { Membership } from "@avazal/auth/membership/membership";
import { Database } from "@avazal/db/client";
import type { DocumentOperationId } from "@avazal/schema/documents/documents";
import { type Member, OrganizationId, UserId } from "@avazal/schema/principal";
import { DateTime, Effect, Option } from "effect";
import { makeOperationRepository } from "../operations/operation-repository";
import { resumableStates } from "../operations/operation-states";
import { databaseCall } from "../repositories/database-call";
import { DocumentSourceAccess } from "../sources/source-access";
import {
  type BindingRow,
  makeSyncRepository,
  type OperationRow,
} from "../sync/sync-repository";
import { publishExecution } from "./publish-execution";

const stillRunning = (op: OperationRow, time: Date) =>
  op.state === "applying" && op.leaseUntil !== null && op.leaseUntil > time;
export const publishWorker = Effect.gen(function* () {
  const db = yield* Database;
  const access = yield* DocumentSourceAccess;
  const members = yield* Membership;
  const sync = makeSyncRepository(db);
  const ops = makeOperationRepository(db);
  const { execute, reconcile, mark } = yield* publishExecution;
  const refuse = (op: OperationRow) =>
    mark(op, op.state === "queued" ? "failed" : "unknown");
  const authorize = (op: OperationRow) =>
    Effect.gen(function* () {
      const member = yield* members.lookup(
        UserId.make(op.actorId),
        OrganizationId.make(op.organizationId)
      );
      if (Option.isNone(member)) {
        return Option.none();
      }
      const actor = member.value;
      const binding = yield* databaseCall(() =>
        sync.binding(op.organizationId, op.documentId)
      );
      const permission = yield* access.check(actor, binding);
      return !permission.canWrite && op.state === "queued"
        ? Option.none()
        : Option.some({ actor, binding });
    }).pipe(
      Effect.tapErrorCause((cause) =>
        Effect.logWarning("Document publish not authorized", cause).pipe(
          Effect.annotateLogs({ operationId: op.id })
        )
      ),
      Effect.catchAll((error) =>
        error._tag === "DocumentStorageFailed" && op.state === "queued"
          ? Effect.fail(error)
          : Effect.succeedNone
      )
    );
  const executeQueued = (
    actor: Member,
    binding: BindingRow,
    op: OperationRow,
    time: Date
  ) =>
    Effect.gen(function* () {
      const claimed = yield* databaseCall(() => ops.claim(op, time));
      if (claimed) {
        yield* execute(actor, binding, claimed);
      }
    });
  const process = (operationId: DocumentOperationId) =>
    Effect.gen(function* () {
      const op = yield* databaseCall(() => ops.get(operationId));
      yield* Effect.annotateCurrentSpan({
        operationId: op.id,
        documentId: op.documentId,
        state: op.state,
        attempt: op.attempts,
      });
      if (!resumableStates.includes(op.state)) {
        return;
      }
      const time = yield* DateTime.nowAsDate;
      if (stillRunning(op, time)) {
        return;
      }
      if (op.state === "applying") {
        yield* mark(op, "unknown");
      }
      const authorized = yield* authorize(op);
      if (Option.isNone(authorized)) {
        yield* refuse(op);
        return;
      }
      const { actor, binding } = authorized.value;
      if (op.state !== "queued") {
        return yield* reconcile(actor, binding, op).pipe(
          Effect.tapErrorCause((cause) =>
            Effect.logWarning("Document publish reconcile failed", cause).pipe(
              Effect.annotateLogs({ operationId: op.id })
            )
          ),
          Effect.catchAll(() => Effect.asVoid(mark(op, "unknown")))
        );
      }
      yield* executeQueued(actor, binding, op, time);
    }).pipe(Effect.withSpan("DocumentSync.process"));
  return process;
});
