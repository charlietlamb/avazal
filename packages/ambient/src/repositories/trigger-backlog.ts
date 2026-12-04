import { outcomeOf } from "@avazal/agents/repositories/run-outcomes";
import { Database } from "@avazal/db/client";
import { agentRun, triggerMatch } from "@avazal/db/schema";
import { RunState } from "@avazal/harnesses/schema/run-state";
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
  Either,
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

interface MatchKey {
  readonly conversationId: string;
  readonly messageId: string;
  readonly triggerId: string;
}

interface FireRow extends MatchKey {
  readonly aboutP: number | null;
  readonly sensitivity: string | null;
  readonly threadId: string | null;
  readonly typeP: number | null;
}

interface RouteRow {
  readonly organizationId: string;
  readonly runId: string;
  readonly seq: number;
}

const FINISHED = RunState.literals.filter((state) =>
  Option.contains(outcomeOf(state), "finished")
);

const decodeFire = Schema.decodeUnknownOption(FireTrigger);
const decodeRoute = Schema.decodeUnknownOption(RouteRun);

const fireOf = ({
  triggerId,
  threadId,
  sensitivity,
  typeP,
  aboutP,
  ...matched
}: FireRow) =>
  decodeFire({
    _tag: "FireTrigger",
    triggerId,
    fired: {
      _tag: "Matched",
      ...matched,
      ...(threadId === null ? {} : { threadId }),
      ...(sensitivity === null
        ? {}
        : { score: { sensitivity, typeP, aboutP } }),
    },
  }).pipe(
    Option.filter((job): job is MatchedFire => job.fired._tag === "Matched")
  );

const routeOf = (row: RouteRow) => decodeRoute({ _tag: "RouteRun", ...row });

const isMatchedFire = (job: Backlogged): job is MatchedFire =>
  job._tag === "FireTrigger";

const keyOf = ({ triggerId, fired }: MatchedFire): MatchKey => ({
  triggerId,
  conversationId: fired.conversationId,
  messageId: fired.messageId,
});

const matchOf = (key: MatchKey) =>
  and(
    eq(triggerMatch.triggerId, key.triggerId),
    eq(triggerMatch.messageSource, "chat"),
    eq(triggerMatch.conversationId, key.conversationId),
    eq(triggerMatch.messageId, key.messageId)
  );

const now = Effect.map(Clock.currentTimeMillis, (at) => new Date(at));

export const TriggerBacklogStoreLive = Layer.effect(
  TriggerBacklogStore,
  Effect.gen(function* () {
    const db = yield* Database;

    const markFires = (keys: readonly MatchKey[], at: Date) =>
      Arr.isNonEmptyReadonlyArray(keys)
        ? Effect.promise(() =>
            db
              .update(triggerMatch)
              .set({ queuedAt: at })
              .where(
                and(isNull(triggerMatch.queuedAt), or(...keys.map(matchOf)))
              )
          )
        : Effect.void;

    const markRoutes = (runIds: readonly string[], at: Date) =>
      Arr.isNonEmptyReadonlyArray(runIds)
        ? Effect.promise(() =>
            db
              .update(agentRun)
              .set({ routesQueuedAt: at })
              .where(
                and(
                  isNull(agentRun.routesQueuedAt),
                  inArray(agentRun.id, runIds)
                )
              )
          )
        : Effect.void;

    const queued = (jobs: readonly Backlogged[]) =>
      Effect.gen(function* () {
        const [routes, fires] = Arr.partition(jobs, isMatchedFire);
        const at = yield* now;
        yield* Effect.all(
          [
            markFires(fires.map(keyOf), at),
            markRoutes(
              routes.map(({ runId }) => runId),
              at
            ),
          ],
          { discard: true }
        );
      }).pipe(Effect.withSpan("TriggerBacklogStore.queued"));

    const decodedOrSettled = <Row, Job>(
      rows: readonly Row[],
      decode: (row: Row) => Option.Option<Job>,
      settle: (rows: readonly Row[], at: Date) => Effect.Effect<void>
    ) =>
      Effect.gen(function* () {
        const [undecodable, jobs] = Arr.partitionMap(rows, (row) =>
          Either.fromOption(decode(row), () => row)
        );
        if (Arr.isNonEmptyReadonlyArray(undecodable)) {
          yield* settle(undecodable, yield* now);
          yield* Effect.logWarning(
            "trigger backlog settled rows it can never send"
          ).pipe(Effect.annotateLogs({ settled: undecodable.length }));
        }
        return jobs;
      });

    const unqueuedFires = (window: BacklogWindow, limit: number) =>
      Effect.promise(() =>
        db
          .select({
            triggerId: triggerMatch.triggerId,
            conversationId: triggerMatch.conversationId,
            messageId: triggerMatch.messageId,
            threadId: triggerMatch.threadId,
            sensitivity: triggerMatch.sensitivity,
            typeP: triggerMatch.typeP,
            aboutP: triggerMatch.aboutP,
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
        Effect.flatMap((rows) => decodedOrSettled(rows, fireOf, markFires))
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
        Effect.flatMap((rows) =>
          decodedOrSettled(rows, routeOf, (settled, at) =>
            markRoutes(
              settled.map(({ runId }) => runId),
              at
            )
          )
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
