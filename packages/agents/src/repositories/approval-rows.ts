import type { SealedTablesShape } from "@avazal/crypto/sealing/sealed-tables";
import { agentAsk } from "@avazal/db/schema";
import type { AskAnswer } from "@avazal/schema/agents/runs/decisions-api";
import type { AskId } from "@avazal/schema/agents/runs/ids";
import { and, eq, gt, isNotNull, ne } from "drizzle-orm";
import { Effect } from "effect";
import type { AskRecord } from "./ask-rows";
import type { RunDb, RunTx } from "./run-store-context";
import type { RunRef } from "./run-store-shape";
import { SealedAsks } from "./sealed-rows";

export const approvalRows = (db: RunDb, sealed: SealedTablesShape) => {
  const forRun = (run: RunRef) =>
    and(
      eq(agentAsk.runId, run.id),
      eq(agentAsk.organizationId, run.organizationId)
    );

  const prepare = (
    row: AskRecord & {
      readonly requestId: string;
      readonly requestHash: string;
      readonly blocker: boolean;
    }
  ) => Effect.map(sealed.seal(SealedAsks, [{ ...row }]), ([value]) => value);

  const insert = (
    tx: RunTx,
    row: NonNullable<Effect.Effect.Success<ReturnType<typeof prepare>>>
  ) => tx.insert(agentAsk).values(row);

  const byRequest = async (tx: RunTx, run: RunRef, requestId: string) => {
    const [row] = await tx
      .select({ id: agentAsk.id, hash: agentAsk.requestHash })
      .from(agentAsk)
      .where(and(forRun(run), eq(agentAsk.requestId, requestId)));
    return row;
  };

  const approvalById = (run: RunRef, id: AskId) =>
    and(forRun(run), eq(agentAsk.id, id), isNotNull(agentAsk.requestId));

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

  return { prepare, insert, byRequest, status, prepareAnswer, transition };
};
