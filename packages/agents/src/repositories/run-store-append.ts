import { agentRun, agentRunEvent } from "@avazal/db/schema";
import type { Envelope } from "@avazal/schema/agents/runs/events";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { makeId } from "@avazal/schema/ids/make-id";
import { and, eq, inArray, sql } from "drizzle-orm";
import { Effect, Option } from "effect";
import { settledOutcomes } from "./run-outcomes";
import { nextState, stateOf } from "./run-rows";
import type { StoreContext } from "./run-store-context";
import { contained, type makeSettle } from "./run-store-settle";
import type { Appended, PlanAppend, RunRef } from "./run-store-shape";
import { SealedRunEvents } from "./sealed-rows";

export const AGENT_RUNS_CHANNEL = "agent_runs";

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
        let state = stateOf(locked);
        const keys = selected.flatMap(({ key }) => (key === null ? [] : [key]));
        const seen = new Set(
          keys.length === 0
            ? []
            : (
                await tx
                  .select({ key: agentRunEvent.key })
                  .from(agentRunEvent)
                  .where(
                    and(
                      eq(agentRunEvent.runId, row.id),
                      inArray(agentRunEvent.key, keys)
                    )
                  )
              ).map(({ key }) => key)
        );
        const fresh = selected
          .map((candidate, index) => ({
            candidate,
            sealedEvent: sealedRows[index]?.event,
          }))
          .filter(({ candidate }) => {
            if (candidate.key === null) {
              return true;
            }
            const duplicate = seen.has(candidate.key);
            seen.add(candidate.key);
            return !duplicate;
          })
          .filter(({ candidate: { event, key } }) => {
            if (event._tag !== "StateChanged") {
              return true;
            }
            const next = nextState(state, [event]);
            const changed = next !== state;
            state = next;
            return changed || key !== null;
          });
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
        if (fresh.length > 0) {
          await tx.execute(
            sql`SELECT pg_notify(${AGENT_RUNS_CHANNEL}, ${JSON.stringify({
              organizationId: row.organizationId,
              runId: row.id,
              seq: lastSeq,
            })})`
          );
        }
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
