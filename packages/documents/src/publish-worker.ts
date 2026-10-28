import { Membership } from "@avazal/auth/membership";
import { Database } from "@avazal/db/client";
import type { DocumentOperationId } from "@avazal/schema/documents";
import { type Member, OrganizationId, UserId } from "@avazal/schema/principal";
import { Clock, Effect, Option } from "effect";
import { databaseCall } from "./document-codec";
import { publishExecution } from "./publish-execution";
import { DocumentSourceAccess } from "./source-access";
import {
  type BindingRow,
  makeSyncRepository,
  type OperationRow,
} from "./sync-repository";

const stillRunning = (op: OperationRow, time: Date) =>
  op.state === "applying" && op.leaseUntil !== null && op.leaseUntil > time;
export const publishWorker = Effect.gen(function* () {
  const db = yield* Database;
  const access = yield* DocumentSourceAccess;
  const members = yield* Membership;
  const sync = makeSyncRepository(db);
  const { execute, reconcile, mark, ops } = yield* publishExecution;
  const now = Clock.currentTimeMillis.pipe(Effect.map((ms) => new Date(ms)));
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
      if (!["queued", "unknown", "applying"].includes(op.state)) {
        return;
      }
      const member = yield* members.lookup(
        UserId.make(op.actorId),
        OrganizationId.make(op.organizationId)
      );
      if (Option.isNone(member)) {
        yield* mark(op, "failed");
        return;
      }
      const actor = member.value;
      const binding = yield* databaseCall(() =>
        sync.binding(op.organizationId, op.documentId)
      );
      const permission = yield* access.check(actor, binding);
      if (!permission.canWrite) {
        yield* mark(op, "failed");
        return;
      }
      const time = yield* now;
      if (stillRunning(op, time)) {
        return;
      }
      if (op.state === "applying") {
        yield* mark(op, "unknown");
      }
      if (op.state !== "queued") {
        return yield* reconcile(actor, binding, op);
      }
      yield* executeQueued(actor, binding, op, time);
    }).pipe(Effect.withSpan("DocumentSync.process"));
  return { process, ops };
});
