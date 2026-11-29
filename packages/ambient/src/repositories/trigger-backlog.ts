import { outcomeOf } from "@avazal/agents/repositories/run-outcomes";
import { Database } from "@avazal/db/client";
import { agentRun, triggerMatch } from "@avazal/db/schema";
import { RunState } from "@avazal/schema/agents/runs/events";
import {
  and,
  asc,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  lte,
  or,
} from "drizzle-orm";
import {
  Array as Arr,
  Clock,
  Context,
  Effect,
  Layer,
  Option,
  Schema,
} from "effect";
import { FireTrigger, RouteRun } from "../domain/jobs";

export type MatchedFire = FireTrigger & {
  readonly fired: Extract<FireTrigger["fired"], { readonly _tag: "Matched" }>;
};

export type Backlogged = MatchedFire | RouteRun;

export interface BacklogWindow {
  readonly from: Date;
  readonly to: Date;
}

export interface TriggerBacklogStoreShape {
  readonly queued: (jobs: readonly Backlogged[]) => Effect.Effect<void>;
  readonly unqueued: (
    window: BacklogWindow,
    limit: number
  ) => Effect.Effect<readonly Backlogged[]>;
}

export class TriggerBacklogStore extends Context.Tag(
  "@avazal/ambient/TriggerBacklogStore"
)<TriggerBacklogStore, TriggerBacklogStoreShape>() {}

const FINISHED = RunState.literals.filter((state) =>
  Option.contains(outcomeOf(state), "finished")
);

const decodeFire = Schema.decodeUnknownOption(FireTrigger);
const decodeRoute = Schema.decodeUnknownOption(RouteRun);

const isMatchedFire = (job: Backlogged): job is MatchedFire =>
  job._tag === "FireTrigger";

const matchOf = (job: MatchedFire) =>
  and(
    eq(triggerMatch.triggerId, job.triggerId),
    eq(triggerMatch.messageSource, "chat"),
    eq(triggerMatch.conversationId, job.fired.conversationId),
    eq(triggerMatch.messageId, job.fired.messageId)
  );

export const TriggerBacklogStoreLive = Layer.effect(
  TriggerBacklogStore,
  Effect.gen(function* () {
    const db = yield* Database;

    const marked = (jobs: readonly Backlogged[], at: Date) => {
      const [routes, fires] = Arr.partition(jobs, isMatchedFire);
      return Effect.all(
        [
          Arr.isNonEmptyReadonlyArray(fires)
            ? Effect.promise(() =>
                db
                  .update(triggerMatch)
                  .set({ queuedAt: at })
                  .where(
                    and(
                      isNull(triggerMatch.queuedAt),
                      or(...fires.map(matchOf))
                    )
                  )
              )
            : Effect.void,
          Arr.isNonEmptyReadonlyArray(routes)
            ? Effect.promise(() =>
                db
                  .update(agentRun)
                  .set({ routesQueuedAt: at })
                  .where(
                    and(
                      isNull(agentRun.routesQueuedAt),
                      inArray(
                        agentRun.id,
                        routes.map(({ runId }) => runId)
                      )
                    )
                  )
              )
            : Effect.void,
        ],
        { discard: true }
      );
    };

    const queued = (jobs: readonly Backlogged[]) =>
      Clock.currentTimeMillis.pipe(
        Effect.flatMap((at) => marked(jobs, new Date(at))),
        Effect.withSpan("TriggerBacklogStore.queued")
      );

    const unqueuedFires = (window: BacklogWindow, limit: number) =>
      Effect.promise(() =>
        db
          .select({
            triggerId: triggerMatch.triggerId,
            conversationId: triggerMatch.conversationId,
            messageId: triggerMatch.messageId,
            threadId: triggerMatch.threadId,
          })
          .from(triggerMatch)
          .where(
            and(
              isNull(triggerMatch.queuedAt),
              eq(triggerMatch.messageSource, "chat"),
              gt(triggerMatch.createdAt, window.from),
              lte(triggerMatch.createdAt, window.to)
            )
          )
          .orderBy(asc(triggerMatch.createdAt))
          .limit(limit)
      ).pipe(
        Effect.map(
          Arr.filterMap(({ triggerId, threadId, ...matched }) =>
            decodeFire({
              _tag: "FireTrigger",
              triggerId,
              fired: {
                _tag: "Matched",
                ...matched,
                ...(threadId === null ? {} : { threadId }),
              },
            }).pipe(
              Option.filter(
                (job): job is MatchedFire => job.fired._tag === "Matched"
              )
            )
          )
        )
      );

    const unqueuedRoutes = (window: BacklogWindow, limit: number) =>
      Effect.promise(() =>
        db
          .select({
            organizationId: agentRun.organizationId,
            runId: agentRun.id,
            seq: agentRun.lastSeq,
          })
          .from(agentRun)
          .where(
            and(
              isNull(agentRun.routesQueuedAt),
              isNotNull(agentRun.routes),
              isNotNull(agentRun.triggerId),
              inArray(agentRun.state, FINISHED),
              gt(agentRun.updatedAt, window.from),
              lte(agentRun.updatedAt, window.to)
            )
          )
          .orderBy(asc(agentRun.updatedAt))
          .limit(limit)
      ).pipe(
        Effect.map(
          Arr.filterMap((row) => decodeRoute({ _tag: "RouteRun", ...row }))
        )
      );

    const unqueued = (window: BacklogWindow, limit: number) =>
      Effect.map(
        Effect.all([
          unqueuedFires(window, limit),
          unqueuedRoutes(window, limit),
        ]),
        Arr.flatten
      ).pipe(Effect.withSpan("TriggerBacklogStore.unqueued"));

    return TriggerBacklogStore.of({ queued, unqueued });
  })
);
