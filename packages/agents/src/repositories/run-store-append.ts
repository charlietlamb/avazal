import { agentRun, agentRunEvent } from "@avazal/db/schema";
import type { Envelope } from "@avazal/schema/agents/runs/events";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { makeId } from "@avazal/schema/ids/make-id";
import { and, eq, inArray, sql } from "drizzle-orm";
import { Effect, Option } from "effect";
import { settledOutcomes } from "./run-outcomes";
import { nextState, stateOf } from "./run-rows";
import type { RunTx, StoreContext } from "./run-store-context";
import { contained, type makeSettle } from "./run-store-settle";
import type { Appended, PlanAppend, RunRef } from "./run-store-shape";
import { SealedRunEvents } from "./sealed-rows";

export const AGENT_RUNS_CHANNEL = "agent_runs";

const lockRun = async (tx: RunTx, row: RunRef) => {
  const [locked] = await tx
    .select({
      lastSeq: agentRun.lastSeq,
      state: agentRun.state,
      requesterUserId: agentRun.requesterUserId,
    })
    .from(agentRun)
    .where(
      and(
        eq(agentRun.id, row.id),
        eq(agentRun.organizationId, row.organizationId)
      )
    )
    .for("update");
  return locked;
};

const seenKeys = async (
  tx: RunTx,
  runId: string,
  candidates: readonly Appended[]
) => {
  const keys = candidates.flatMap(({ key }) => (key === null ? [] : [key]));
  return new Set(
    keys.length === 0
      ? []
      : (
          await tx
            .select({ key: agentRunEvent.key })
            .from(agentRunEvent)
            .where(
              and(
                eq(agentRunEvent.runId, runId),
                inArray(agentRunEvent.key, keys)
              )
            )
        ).map(({ key }) => key)
  );
};

const unseen = (seen: Set<string | null>, key: string | null) => {
  if (key === null) {
    return true;
  }
  const duplicate = seen.has(key);
  seen.add(key);
  return !duplicate;
};

const notify = (tx: RunTx, row: RunRef, seq: number) =>
  tx.execute(
    sql`SELECT pg_notify(${AGENT_RUNS_CHANNEL}, ${JSON.stringify({
      organizationId: row.organizationId,
      runId: row.id,
      seq,
    })})`
  );

const notifyIfAppended = async (
  tx: RunTx,
  row: RunRef,
  seq: number,
  count: number
) => {
  if (count > 0) {
    await notify(tx, row, seq);
  }
};

const advancing = (initial: ReturnType<typeof stateOf>) => {
  let state = initial;
  return ({ event, key }: Appended) => {
    if (event._tag !== "StateChanged") {
      return true;
    }
    const next = nextState(state, [event]);
    const changed = next !== state;
    state = next;
    return changed || key !== null;
  };
};

export const makeAppend = (
  { db, sealed, now }: StoreContext,
  settle: ReturnType<typeof makeSettle>
) =>
  Effect.fn("RunStore.append")(function* <A>(
    row: RunRef,
    events: readonly Appended[],
    cursor: Option.Option<string>,
    plan?: PlanAppend<A>
  ) {
    const at = yield* now;
    const candidates = yield* Effect.forEach(events, (appended) =>
      Effect.map(makeId("arev"), (id) => ({ id, ...appended }))
    );
    const sealedRows = yield* sealed.seal(
      SealedRunEvents,
      candidates.map(({ id, event }) => ({
        id,
        organizationId: row.organizationId,
        event,
      }))
    );
    const committed = yield* Effect.promise(() =>
      db.transaction(async (tx) => {
        const locked = await lockRun(tx, row);
        if (locked === undefined) {
          return { envelopes: [], settled: [], value: undefined };
        }
        const planned = await plan?.(tx, locked);
        if (planned?.take === 0) {
          return { envelopes: [], settled: [], value: planned.value };
        }
        const selected = candidates.slice(
          0,
          planned?.take ?? candidates.length
        );
        const advances = advancing(stateOf(locked));
        const seen = await seenKeys(tx, row.id, selected);
        const fresh = selected
          .map((candidate, index) => ({
            candidate,
            sealedEvent: sealedRows[index]?.event,
          }))
          .filter(({ candidate }) => unseen(seen, candidate.key))
          .filter(({ candidate }) => advances(candidate));
        const envelopes: Envelope[] = fresh.map(({ candidate }, index) => ({
          runId: row.id as AgentRunId,
          seq: locked.lastSeq + index + 1,
          at,
          event: candidate.event,
        }));
        if (fresh.length > 0) {
          await tx.insert(agentRunEvent).values(
            fresh.map(({ candidate, sealedEvent }, index) => ({
              id: candidate.id,
              organizationId: row.organizationId,
              runId: row.id,
              seq: locked.lastSeq + index + 1,
              key: candidate.key,
              at,
              event: sealedEvent as Uint8Array,
            }))
          );
        }
        const lastSeq = locked.lastSeq + fresh.length;
        await tx
          .update(agentRun)
          .set({
            lastSeq,
            state: nextState(
              stateOf(locked),
              envelopes.map(({ event }) => event)
            ),
            ...Option.match(cursor, {
              onNone: () => ({}),
              onSome: (value) => ({ cursor: value }),
            }),
            ...(fresh.length > 0 ? { updatedAt: at } : {}),
          })
          .where(eq(agentRun.id, row.id));
        await notifyIfAppended(tx, row, lastSeq, fresh.length);
        return {
          envelopes,
          value: planned?.value,
          settled: settledOutcomes(stateOf(locked), envelopes),
        };
      })
    );
    yield* settle(row.id, committed.settled).pipe(contained);
    return committed;
  });
