import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { agentAsk, agentRun } from "@avazal/db/schema";
import { FINAL_STATES } from "@avazal/harnesses/schema/run-state";
import type {
  AskAnswer,
  AskStatus,
} from "@avazal/schema/agents/runs/decisions-api";
import type { AskAction } from "@avazal/schema/agents/runs/events";
import type { AgentRunId, AskId } from "@avazal/schema/agents/runs/ids";
import type { Member, OrganizationId } from "@avazal/schema/principal";
import type { AskInput } from "@avazal/schema/public/run-ask";
import {
  and,
  eq,
  gt,
  inArray,
  isNull,
  ne,
  notInArray,
  or,
  type SQL,
} from "drizzle-orm";
import { Array as Arr, Context, Effect, Layer, type Option } from "effect";
import { SealedAsks } from "./sealed-rows";

export interface AskRecord {
  readonly action: AskAction | null;
  readonly actionHash: string | null;
  readonly createdAt: Date;
  readonly expiresAt: Date;
  readonly id: string;
  readonly organizationId: string;
  readonly question: Omit<AskInput, "action">;
  readonly requestLookup?: Uint8Array | null;
  readonly runId: string;
  readonly status: AskStatus;
}

export interface AskDecision {
  readonly actionHash: string | null;
  readonly answer: AskAnswer;
  readonly at: Date;
  readonly decidedBy: string;
  readonly id: string;
  readonly organizationId: string;
}

export interface AskRowsShape {
  readonly consume: (
    runId: AgentRunId,
    actionHash: string,
    unlocking: readonly AskStatus[],
    at: Date
  ) => Effect.Effect<boolean>;
  readonly decide: (decision: AskDecision) => Effect.Effect<boolean>;
  readonly find: (
    organizationId: OrganizationId,
    id: AskId
  ) => Effect.Effect<Option.Option<AskRecord>>;
  readonly hasOtherPending: (
    runId: string,
    except: AskId
  ) => Effect.Effect<boolean>;
  readonly insert: (ask: AskRecord) => Effect.Effect<void>;
  readonly pendingFor: (
    member: Member,
    at: Date
  ) => Effect.Effect<readonly AskRecord[]>;
}

export class AskRows extends Context.Tag("@avazal/agents/AskRows")<
  AskRows,
  AskRowsShape
>() {}

export const AskRowsLive = Layer.effect(
  AskRows,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;

    const opened = (rows: (typeof agentAsk.$inferSelect)[]) =>
      sealed.open(SealedAsks, rows);

    const where = (condition: SQL | undefined) =>
      Effect.promise(() => db.select().from(agentAsk).where(condition)).pipe(
        Effect.flatMap(opened)
      );

    const insert = Effect.fn("AskRows.insert")(function* (ask: AskRecord) {
      const rows = yield* sealed.seal(SealedAsks, [{ ...ask }]);
      yield* Effect.promise(() => db.insert(agentAsk).values(rows));
    });

    const find = (organizationId: OrganizationId, id: AskId) =>
      where(
        and(eq(agentAsk.id, id), eq(agentAsk.organizationId, organizationId))
      ).pipe(Effect.map(Arr.head));

    const hasOtherPending = (runId: string, except: AskId) =>
      where(
        and(
          eq(agentAsk.runId, runId),
          eq(agentAsk.status, "pending"),
          ne(agentAsk.id, except)
        )
      ).pipe(Effect.map(Arr.isNonEmptyReadonlyArray));

    const decide = Effect.fn("AskRows.decide")(function* (
      decision: AskDecision
    ) {
      const [row] = yield* sealed.seal(SealedAsks, [
        {
          id: decision.id,
          organizationId: decision.organizationId,
          answer: decision.answer,
        },
      ]);
      const updated = yield* Effect.promise(() =>
        db
          .update(agentAsk)
          .set({
            status: decision.answer.decision,
            answer: row?.answer,
            actionHash: decision.actionHash,
            decidedBy: decision.decidedBy,
            decidedAt: decision.at,
          })
          .where(
            and(eq(agentAsk.id, decision.id), eq(agentAsk.status, "pending"))
          )
          .returning({ id: agentAsk.id })
      );
      return Arr.isNonEmptyReadonlyArray(updated);
    });

    const pendingFor = Effect.fn("AskRows.pendingFor")(function* (
      member: Member,
      at: Date
    ) {
      const rows = yield* Effect.promise(() =>
        db
          .select({ ask: agentAsk })
          .from(agentAsk)
          .innerJoin(agentRun, eq(agentRun.id, agentAsk.runId))
          .where(
            and(
              eq(agentAsk.organizationId, member.organizationId),
              eq(agentRun.requesterUserId, member.userId),
              eq(agentAsk.status, "pending"),
              gt(agentAsk.expiresAt, at),
              or(
                isNull(agentAsk.requestLookup),
                notInArray(agentRun.state, [...FINAL_STATES])
              )
            )
          )
      );
      return yield* opened(rows.map(({ ask }) => ask));
    });

    const consume = Effect.fn("AskRows.consume")(function* (
      runId: AgentRunId,
      actionHash: string,
      unlocking: readonly AskStatus[],
      at: Date
    ) {
      const usable = db
        .select({ id: agentAsk.id })
        .from(agentAsk)
        .where(
          and(
            eq(agentAsk.runId, runId),
            eq(agentAsk.actionHash, actionHash),
            inArray(agentAsk.status, [...unlocking]),
            isNull(agentAsk.usedAt),
            gt(agentAsk.expiresAt, at)
          )
        )
        .limit(1)
        .for("update", { skipLocked: true });
      const used = yield* Effect.promise(() =>
        db
          .update(agentAsk)
          .set({ usedAt: at })
          .where(inArray(agentAsk.id, usable))
          .returning({ id: agentAsk.id })
      );
      return Arr.isNonEmptyReadonlyArray(used);
    });

    return AskRows.of({
      insert,
      find,
      hasOtherPending,
      decide,
      pendingFor,
      consume,
    });
  })
);
