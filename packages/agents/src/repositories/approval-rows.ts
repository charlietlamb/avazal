import {
  SealedTables,
  type SealedTablesShape,
} from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { agentAsk } from "@avazal/db/schema";
import type { AskAnswer } from "@avazal/schema/agents/runs/decisions-api";
import type { AskId } from "@avazal/schema/agents/runs/ids";
import { and, eq, gt, isNotNull, ne, type SQL } from "drizzle-orm";
import { Context, Effect, Layer } from "effect";
import type { AskRecord } from "./ask-rows";
import type { RunDb, RunTx } from "./run-store-context";
import type { RunRef } from "./run-store-shape";
import { SealedAsks } from "./sealed-rows";

const approvalRows = (db: RunDb, sealed: SealedTablesShape) => {
  const forRun = (run: RunRef) =>
    and(
      eq(agentAsk.runId, run.id),
      eq(agentAsk.organizationId, run.organizationId)
    );

  const prepare = (
    row: AskRecord & {
      readonly request: typeof SealedAsks.cells.request.Type;
      readonly blocker: boolean;
    }
  ) => Effect.map(sealed.seal(SealedAsks, [{ ...row }]), ([value]) => value);

  const insert = (
    tx: RunTx,
    row: NonNullable<Effect.Effect.Success<ReturnType<typeof prepare>>>
  ) => tx.insert(agentAsk).values(row);

  const matchRequest = (run: RunRef, key: string) =>
    sealed.lookup(SealedAsks, "requestLookup", run.organizationId, key);

  const byRequest = async (tx: RunTx, run: RunRef, match: SQL) => {
    const rows = await tx
      .select({
        id: agentAsk.id,
        organizationId: agentAsk.organizationId,
        request: agentAsk.request,
      })
      .from(agentAsk)
      .where(and(forRun(run), match));
    const [row] = await Effect.runPromise(sealed.open(SealedAsks, rows));
    return row;
  };

  const approvalById = (run: RunRef, id: AskId) =>
    and(forRun(run), eq(agentAsk.id, id), isNotNull(agentAsk.requestLookup));

  const status = (run: RunRef, id: AskId) =>
    Effect.gen(function* () {
      const rows = yield* Effect.promise(() =>
        db
          .select({
            id: agentAsk.id,
            organizationId: agentAsk.organizationId,
            status: agentAsk.status,
            expiresAt: agentAsk.expiresAt,
            answer: agentAsk.answer,
          })
          .from(agentAsk)
          .where(approvalById(run, id))
      );
      const [row] = yield* sealed.open(SealedAsks, rows);
      return row;
    });

  const prepareAnswer = (run: RunRef, id: AskId, answer: AskAnswer) =>
    Effect.map(
      sealed.seal(SealedAsks, [
        { organizationId: run.organizationId, id, answer },
      ]),
      ([value]) => value
    );

  const transition = async (
    tx: RunTx,
    run: RunRef,
    id: AskId,
    at: Date,
    updates: Pick<
      typeof agentAsk.$inferInsert,
      "status" | "answer" | "actionHash" | "decidedBy"
    >
  ) => {
    const [row] = await tx
      .select({
        status: agentAsk.status,
        expiresAt: agentAsk.expiresAt,
      })
      .from(agentAsk)
      .where(approvalById(run, id));
    if (row === undefined) {
      return "missing";
    }
    if (row.status === "withdrawn" && updates.status === "withdrawn") {
      return "alreadyWithdrawn";
    }
    if (row.status !== "pending") {
      return "closed";
    }
    if (row.expiresAt <= at) {
      return "expired";
    }
    await tx
      .update(agentAsk)
      .set({ ...updates, decidedAt: at })
      .where(approvalById(run, id));
    const [waiting] = await tx
      .select({ id: agentAsk.id })
      .from(agentAsk)
      .where(
        and(
          forRun(run),
          ne(agentAsk.id, id),
          eq(agentAsk.status, "pending"),
          gt(agentAsk.expiresAt, at)
        )
      )
      .limit(1);
    return waiting === undefined ? "settled" : "waiting";
  };

  return {
    prepare,
    insert,
    matchRequest,
    byRequest,
    status,
    prepareAnswer,
    transition,
  };
};

export class ApprovalRows extends Context.Tag("@avazal/agents/ApprovalRows")<
  ApprovalRows,
  ReturnType<typeof approvalRows>
>() {}

export const ApprovalRowsLive = Layer.effect(
  ApprovalRows,
  Effect.gen(function* () {
    return approvalRows(yield* Database, yield* SealedTables);
  })
);
