import { agentRun, agentRunEvent } from "@avazal/db/schema";
import type { Envelope } from "@avazal/schema/agents/runs/events";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { Member } from "@avazal/schema/principal";
import { and, asc, desc, eq, gt, inArray, like, type SQL } from "drizzle-orm";
import { Array as Arr, Chunk, Effect, Option, Stream } from "effect";
import { eventColumns } from "./run-rows";
import { ownedBy, type StoreContext } from "./run-store-context";
import { SealedRunEvents } from "./sealed-rows";

const EVENT_PAGE = 500;

export const makeRunEvents = ({ db, sealed }: StoreContext) => {
  const envelopes = (where: SQL | undefined, limit?: number) =>
    Effect.promise(() => {
      const query = db
        .select(eventColumns)
        .from(agentRunEvent)
        .where(where)
        .orderBy(asc(agentRunEvent.seq))
        .$dynamic();
      return limit === undefined ? query : query.limit(limit);
    }).pipe(
      Effect.flatMap((found) => sealed.open(SealedRunEvents, found)),
      Effect.map(
        Arr.map(
          (event): Envelope => ({
            runId: event.runId as AgentRunId,
            seq: event.seq,
            at: event.at,
            event: event.event,
          })
        )
      )
    );

  const events = (organizationId: string, runId: string, after: number) =>
    Stream.paginateChunkEffect(after, (from) =>
      Effect.map(
        envelopes(
          and(
            eq(agentRunEvent.organizationId, organizationId),
            eq(agentRunEvent.runId, runId),
            gt(agentRunEvent.seq, from)
          ),
          EVENT_PAGE
        ),
        (page) => [
          Chunk.unsafeFromArray(page),
          page.length < EVENT_PAGE
            ? Option.none()
            : Option.fromNullable(page.at(-1)?.seq),
        ]
      )
    ).pipe(
      Stream.runCollect,
      Effect.map(Chunk.toReadonlyArray),
      Effect.withSpan("RunStore.events")
    );

  const eventsOf = (organizationId: string, runIds: readonly AgentRunId[]) =>
    Arr.isEmptyReadonlyArray(runIds)
      ? Effect.succeed(new Map<string, readonly Envelope[]>())
      : envelopes(
          and(
            eq(agentRunEvent.organizationId, organizationId),
            inArray(agentRunEvent.runId, [...runIds])
          )
        ).pipe(
          Effect.map(
            (found): ReadonlyMap<string, readonly Envelope[]> =>
              Map.groupBy(found, (envelope) => envelope.runId)
          ),
          Effect.withSpan("RunStore.eventsOf")
        );

  const recentPullRequests = (member: Member, runId: AgentRunId) =>
    Effect.promise(() =>
      db
        .select(eventColumns)
        .from(agentRunEvent)
        .innerJoin(
          agentRun,
          and(
            eq(agentRun.id, agentRunEvent.runId),
            eq(agentRun.organizationId, agentRunEvent.organizationId)
          )
        )
        .where(
          and(
            eq(agentRun.id, runId),
            ownedBy(member),
            like(agentRunEvent.key, "pr:%")
          )
        )
        .orderBy(desc(agentRunEvent.seq))
        .limit(5)
    ).pipe(
      Effect.flatMap((found) => sealed.open(SealedRunEvents, found)),
      Effect.map((rows) =>
        rows.flatMap(({ event }) =>
          event._tag === "PullRequest" ? [event.url] : []
        )
      ),
      Effect.withSpan("RunStore.recentPullRequests")
    );

  return { events, eventsOf, recentPullRequests };
};
