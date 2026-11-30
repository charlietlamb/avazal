import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { agentRun, agentRunEvent } from "@avazal/db/schema";
import {
  type Envelope,
  FINAL_STATES,
  type RunEvent,
} from "@avazal/schema/agents/runs/events";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import {
  RouteDelivery,
  type RunOutcome,
  type RunView,
  type TriggerCause,
} from "@avazal/schema/agents/runs/run";
import { RunOverlap } from "@avazal/schema/ambient/triggers/errors";
import type { RunMatch } from "@avazal/schema/ambient/triggers/fired";
import type { ReportRoute } from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import type { ConversationId } from "@avazal/schema/chat/ids";
import { makeId } from "@avazal/schema/ids/make-id";
import type { Member, RunApprovals } from "@avazal/schema/principal";
import {
  and,
  asc,
  count,
  desc,
  eq,
  getTableColumns,
  gt,
  gte,
  inArray,
  isNull,
  like,
  lt,
  notInArray,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import {
  Array as Arr,
  type Cause,
  Chunk,
  Clock,
  Config,
  Context,
  Data,
  Duration,
  Effect,
  Layer,
  Option,
  Schema,
  Stream,
} from "effect";
import type { ThreadReply } from "../ports/run-replies";
import { RunSettled } from "../ports/run-settled";
import { RunWake } from "../services/run-wake";
import {
  runOutcomeOf,
  type SettledOutcome,
  settledOutcomes,
} from "./run-outcomes";
import {
  eventColumns,
  nextState,
  type RunRow,
  stateOf,
  viewColumns,
  viewOf,
} from "./run-rows";
import { SealedRunEvents, SealedRuns } from "./sealed-rows";

export const AGENT_RUNS_CHANNEL = "agent_runs";

export interface Appended {
  readonly event: RunEvent;
  readonly key: string | null;
}

export type NewRun = Omit<
  RunRow,
  | "lastSeq"
  | "watch"
  | "leaseOwner"
  | "leaseUntil"
  | "createdAt"
  | "updatedAt"
  | "reply"
  | "triggerId"
  | "preapproved"
  | "places"
  | "reads"
  | "routes"
  | "outcome"
  | "deliveries"
  | "triggerCause"
  | "match"
>;

export interface StartSnapshot extends RunApprovals {
  readonly routes?: readonly ReportRoute[];
}

export interface RunThread {
  readonly connectionId: string;
  readonly conversationId: ConversationId;
  readonly organizationId: string;
  readonly threadRootId: string;
  readonly userId: string;
}

export interface RunQuota {
  readonly cause: TriggerCause;
  readonly hourly?: { readonly limit: number; readonly since: Date };
  readonly limit: number;
  readonly match?: RunMatch;
  readonly overlap?: boolean;
  readonly since: Date;
  readonly triggerId: TriggerId;
}

export class DailyRunLimit extends Data.TaggedError("DailyRunLimit") {}
export class HourlyRunLimit extends Data.TaggedError("HourlyRunLimit") {}

export interface RunStoreShape {
  readonly append: (
    row: Pick<RunRow, "id" | "organizationId">,
    events: readonly Appended[],
    cursor?: Option.Option<string>
  ) => Effect.Effect<readonly Envelope[]>;
  readonly attach: (
    runId: string,
    external: { readonly id: string; readonly url: string | null }
  ) => Effect.Effect<void>;
  readonly claim: (
    owner: string,
    limit: number,
    lease: Duration.Duration
  ) => Effect.Effect<readonly RunRow[]>;
  readonly create: (run: NewRun) => Effect.Effect<Option.Option<RunRow>>;
  readonly createWithin: (
    run: NewRun,
    quota: RunQuota,
    approvals?: StartSnapshot
  ) => Effect.Effect<
    Option.Option<RunRow>,
    DailyRunLimit | HourlyRunLimit | RunOverlap
  >;
  readonly events: (
    organizationId: string,
    runId: string,
    after: number
  ) => Effect.Effect<readonly Envelope[]>;
  readonly eventsOf: (
    organizationId: string,
    runIds: readonly AgentRunId[]
  ) => Effect.Effect<ReadonlyMap<string, readonly Envelope[]>>;
  readonly find: (
    member: Member,
    runId: AgentRunId
  ) => Effect.Effect<Option.Option<RunRow>>;
  readonly inThread: (
    thread: RunThread
  ) => Effect.Effect<Option.Option<RunRow>>;
  readonly linked: (
    organizationId: string,
    harness: string,
    externalId: string
  ) => Effect.Effect<readonly RunRow[]>;
  readonly list: (member: Member) => Effect.Effect<readonly RunView[]>;
  readonly listForTriggers: (
    organizationId: string,
    triggerIds: readonly TriggerId[]
  ) => Effect.Effect<readonly RunView[]>;
  readonly nextClaimable: (
    held: readonly string[]
  ) => Effect.Effect<Option.Option<Date>>;
  readonly recentPullRequests: (
    member: Member,
    runId: AgentRunId
  ) => Effect.Effect<readonly string[]>;
  readonly recordDeliveries: (
    runId: string,
    deliveries: readonly RouteDelivery[]
  ) => Effect.Effect<void>;
  readonly release: (
    runId: string,
    owner: string,
    watch: boolean
  ) => Effect.Effect<void>;
  readonly renew: (
    runId: string,
    owner: string,
    lease: Duration.Duration
  ) => Effect.Effect<boolean>;
  readonly reply: (runId: string, reply: ThreadReply) => Effect.Effect<void>;
  readonly row: (runId: string) => Effect.Effect<Option.Option<RunRow>>;
  readonly rowsOf: (
    organizationId: string,
    runIds: readonly AgentRunId[]
  ) => Effect.Effect<readonly RunRow[]>;
  readonly stop: (runId: string) => Effect.Effect<void>;
  readonly touch: (
    organizationId: string,
    harness: string,
    externalId: string,
    at: Date
  ) => Effect.Effect<boolean>;
  readonly wake: (runId: string) => Effect.Effect<void>;
}

export class RunStore extends Context.Tag("@avazal/agents/RunStore")<
  RunStore,
  RunStoreShape
>() {}

const encodeDeliveries = Schema.encodeSync(Schema.Array(RouteDelivery));

const MAX_LIST = 200;
const EVENT_PAGE = 500;
const START_GRACE = Duration.minutes(2);
const TriggerOverlapMax = Config.duration("TRIGGER_OVERLAP_MAX").pipe(
  Config.withDefault(Duration.hours(6))
);

const threadColumns = {
  id: agentRun.id,
  organizationId: agentRun.organizationId,
  source: agentRun.source,
};

export const RunStoreLive = Layer.effect(
  RunStore,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const runWake = yield* RunWake;
    const overlapMax = yield* TriggerOverlapMax;
    const runSettled = yield* Effect.serviceOption(RunSettled);
    const now = Effect.map(Clock.currentTimeMillis, (ms) => new Date(ms));
    const later = (lease: Duration.Duration) =>
      Effect.map(
        now,
        (at) => new Date(at.getTime() + Duration.toMillis(lease))
      );

    const read = <K extends keyof typeof agentRun.$inferSelect>(
      fields: { readonly [P in K]: (typeof agentRun)[P] },
      where: SQL | undefined,
      limit = MAX_LIST
    ) =>
      Effect.promise(() =>
        db
          .select(fields)
          .from(agentRun)
          .where(where)
          .orderBy(desc(agentRun.updatedAt))
          .limit(limit)
      ).pipe(Effect.flatMap((found) => sealed.open(SealedRuns, found)));

    const rows = (where: SQL | undefined, limit = MAX_LIST) =>
      read(getTableColumns(agentRun), where, limit);

    const one = (where: SQL | undefined) =>
      Effect.map(rows(where, 1), Arr.head);

    const prepare = Effect.fn("RunStore.prepare")(function* (
      run: NewRun,
      origin: Pick<RunQuota, "cause" | "match" | "triggerId"> | null,
      approvals: StartSnapshot | null
    ) {
      const at = yield* now;
      const full = {
        ...run,
        lastSeq: 0,
        watch: true,
        leaseOwner: "starting",
        leaseUntil: yield* later(START_GRACE),
        reply: null,
        triggerId: origin?.triggerId ?? null,
        triggerCause: origin?.cause ?? null,
        match: origin?.match ?? null,
        preapproved: approvals?.preapproved ?? null,
        places: approvals?.places ?? null,
        reads: approvals?.reads ?? null,
        routes: approvals?.routes ?? null,
        outcome: null,
        deliveries: null,
        createdAt: at,
        updatedAt: at,
      };
      const [sealedRow] = yield* sealed.seal(SealedRuns, [full]);
      if (sealedRow === undefined) {
        return yield* Effect.die(new Error("sealing returned no row"));
      }
      return { full, sealedRow };
    });

    const inserted = (full: RunRow, wasInserted: boolean) =>
      wasInserted
        ? Option.some({ ...full, leaseOwner: null, leaseUntil: null })
        : Option.none();

    const create = Effect.fn("RunStore.create")(function* (run: NewRun) {
      const { full, sealedRow } = yield* prepare(run, null, null);
      const ids = yield* Effect.promise(() =>
        db
          .insert(agentRun)
          .values(sealedRow)
          .onConflictDoNothing()
          .returning({ id: agentRun.id })
      );
      return inserted(full, Arr.isNonEmptyReadonlyArray(ids));
    });

    const isFinal = (state: string) =>
      FINAL_STATES.some((final) => final === state);

    const hasActiveRun = async (
      tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
      run: NewRun,
      quota: RunQuota,
      since: Date
    ) => {
      const [active] = await tx
        .select({ id: agentRun.id })
        .from(agentRun)
        .where(
          and(
            eq(agentRun.organizationId, run.organizationId),
            eq(agentRun.triggerId, quota.triggerId),
            notInArray(agentRun.state, [...FINAL_STATES]),
            gt(agentRun.createdAt, since)
          )
        )
        .limit(1);
      return active !== undefined;
    };

    const runsSince = async (
      tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
      run: NewRun,
      quota: RunQuota,
      since: Date
    ) => {
      const [found] = await tx
        .select({ total: count() })
        .from(agentRun)
        .where(
          and(
            eq(agentRun.organizationId, run.organizationId),
            eq(agentRun.triggerId, quota.triggerId),
            gte(agentRun.createdAt, since)
          )
        );
      return found?.total ?? 0;
    };

    const capped = async (
      tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
      run: NewRun,
      quota: RunQuota
    ) => {
      if ((await runsSince(tx, run, quota, quota.since)) >= quota.limit) {
        return "full" as const;
      }
      const { hourly } = quota;
      return hourly !== undefined &&
        (await runsSince(tx, run, quota, hourly.since)) >= hourly.limit
        ? ("hourly" as const)
        : undefined;
    };

    const createWithin = Effect.fn("RunStore.createWithin")(function* (
      run: NewRun,
      quota: RunQuota,
      approvals?: StartSnapshot
    ) {
      const { full, sealedRow } = yield* prepare(run, quota, approvals ?? null);
      const overlapSince = new Date(
        full.createdAt.getTime() - Duration.toMillis(overlapMax)
      );
      const outcome = yield* Effect.promise(() =>
        db.transaction(async (tx) => {
          await tx.execute(
            sql`select pg_advisory_xact_lock(hashtext(${quota.triggerId}))`
          );
          const [existing] = await tx
            .select({ state: agentRun.state })
            .from(agentRun)
            .where(eq(agentRun.id, run.id));
          if (existing !== undefined) {
            return isFinal(existing.state) ? "existing" : "overlap";
          }
          if (
            quota.overlap &&
            (await hasActiveRun(tx, run, quota, overlapSince))
          ) {
            return "overlap" as const;
          }
          const refused = await capped(tx, run, quota);
          if (refused !== undefined) {
            return refused;
          }
          await tx.insert(agentRun).values(sealedRow);
          return "created" as const;
        })
      );
      if (outcome === "full") {
        return yield* new DailyRunLimit();
      }
      if (outcome === "hourly") {
        return yield* new HourlyRunLimit();
      }
      if (outcome === "overlap") {
        return yield* new RunOverlap({
          message: "This trigger already has a run in progress.",
        });
      }
      return inserted(full, outcome === "created");
    });

    const recordOutcome = (
      run: Pick<RunRow, "id" | "organizationId">,
      outcome: RunOutcome
    ) =>
      sealed
        .seal(SealedRuns, [
          { id: run.id, organizationId: run.organizationId, outcome },
        ])
        .pipe(
          Effect.flatMap(([row]) =>
            Effect.promise(() =>
              db
                .update(agentRun)
                .set({ outcome: row?.outcome ?? null })
                .where(eq(agentRun.id, run.id))
            )
          ),
          Effect.asVoid,
          Effect.withSpan("RunStore.recordOutcome")
        );

    const contained = Effect.catchAllCause((cause: Cause.Cause<unknown>) =>
      Effect.logError("run settled failed", cause)
    );

    const settle = Effect.fn("RunStore.settle")(function* (
      runId: string,
      settled: readonly SettledOutcome[]
    ) {
      if (Arr.isEmptyReadonlyArray(settled)) {
        return;
      }
      const run = yield* one(eq(agentRun.id, runId));
      if (Option.isNone(run)) {
        return;
      }
      const { triggerId, organizationId } = run.value;
      if (
        triggerId !== null &&
        settled.some(({ outcome }) => outcome !== "asks")
      ) {
        const envelopes = yield* events(organizationId, runId, 0);
        yield* recordOutcome(
          run.value,
          runOutcomeOf(envelopes.map(({ event }) => event))
        );
      }
      if (Option.isNone(runSettled)) {
        return;
      }
      yield* Effect.forEach(
        settled,
        ({ outcome, seq }) =>
          runSettled.value
            .settled({ run: run.value, outcome, seq })
            .pipe(contained, Effect.annotateLogs({ runId, seq, outcome })),
        { discard: true }
      );
    });

    const append = Effect.fn("RunStore.append")(function* (
      row: Pick<RunRow, "id" | "organizationId">,
      events: readonly Appended[],
      cursor: Option.Option<string> = Option.none()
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
            .select({ lastSeq: agentRun.lastSeq, state: agentRun.state })
            .from(agentRun)
            .where(eq(agentRun.id, row.id))
            .for("update");
          if (locked === undefined) {
            return { envelopes: [], settled: [] };
          }
          let state = stateOf(locked);
          const keys = candidates.flatMap(({ key }) =>
            key === null ? [] : [key]
          );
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
          const fresh = candidates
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
            settled: settledOutcomes(stateOf(locked), envelopes),
          };
        })
      );
      yield* settle(row.id, committed.settled).pipe(contained);
      return committed.envelopes;
    });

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

    const claim = Effect.fn("RunStore.claim")(function* (
      owner: string,
      limit: number,
      lease: Duration.Duration
    ) {
      const at = yield* now;
      const until = yield* later(lease);
      const claimable = db
        .select({ id: agentRun.id })
        .from(agentRun)
        .where(
          and(
            eq(agentRun.watch, true),
            or(isNull(agentRun.leaseUntil), lt(agentRun.leaseUntil, at))
          )
        )
        .orderBy(asc(agentRun.updatedAt))
        .limit(limit)
        .for("update", { skipLocked: true });
      const claimed = yield* Effect.promise(() =>
        db
          .update(agentRun)
          .set({ leaseOwner: owner, leaseUntil: until })
          .where(inArray(agentRun.id, claimable))
          .returning()
      );
      return yield* sealed.open(SealedRuns, claimed);
    });

    const nextClaimable = (held: readonly string[]) =>
      Effect.flatMap(now, (at) =>
        Effect.promise(() =>
          db
            .select({
              due: sql<Date>`coalesce(${agentRun.leaseUntil}, ${at})`.mapWith(
                agentRun.leaseUntil
              ),
            })
            .from(agentRun)
            .where(
              and(
                eq(agentRun.watch, true),
                held.length === 0
                  ? undefined
                  : notInArray(agentRun.id, [...held])
              )
            )
            .orderBy(sql`1`)
            .limit(1)
        )
      ).pipe(
        Effect.map((found) =>
          Option.flatMap(Arr.head(found), ({ due }) => Option.fromNullable(due))
        ),
        Effect.withSpan("RunStore.nextClaimable")
      );

    return RunStore.of({
      create,
      createWithin,
      nextClaimable,
      recentPullRequests: (member, runId) =>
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
                eq(agentRun.organizationId, member.organizationId),
                eq(agentRun.requesterUserId, member.userId),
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
        ),
      list: (member) =>
        read(
          viewColumns,
          and(
            eq(agentRun.organizationId, member.organizationId),
            eq(agentRun.requesterUserId, member.userId)
          )
        ).pipe(Effect.map(Arr.map(viewOf)), Effect.withSpan("RunStore.list")),
      listForTriggers: (organizationId, triggerIds) =>
        (triggerIds.length === 0
          ? Effect.succeed([])
          : read(
              viewColumns,
              and(
                eq(agentRun.organizationId, organizationId),
                inArray(agentRun.triggerId, [...triggerIds])
              )
            )
        ).pipe(
          Effect.map(Arr.map(viewOf)),
          Effect.withSpan("RunStore.listForTriggers")
        ),
      find: (member, runId) =>
        one(
          and(
            eq(agentRun.organizationId, member.organizationId),
            eq(agentRun.requesterUserId, member.userId),
            eq(agentRun.id, runId)
          )
        ).pipe(Effect.withSpan("RunStore.find")),
      row: (runId) =>
        one(eq(agentRun.id, runId)).pipe(Effect.withSpan("RunStore.row")),
      rowsOf: (organizationId, runIds) =>
        Arr.isEmptyReadonlyArray(runIds)
          ? Effect.succeed([])
          : rows(
              and(
                eq(agentRun.organizationId, organizationId),
                inArray(agentRun.id, [...runIds])
              ),
              runIds.length
            ).pipe(Effect.withSpan("RunStore.rowsOf")),
      inThread: (thread) =>
        read(
          threadColumns,
          and(
            eq(agentRun.organizationId, thread.organizationId),
            eq(agentRun.requesterUserId, thread.userId),
            eq(agentRun.connectionId, thread.connectionId)
          )
        ).pipe(
          Effect.map(
            Arr.findFirst(
              ({ source }) =>
                source._tag === "ChatThread" &&
                source.conversationId === thread.conversationId &&
                source.threadRootId === thread.threadRootId
            )
          ),
          Effect.flatMap(
            Option.match({
              onNone: () => Effect.succeedNone,
              onSome: ({ id }) => one(eq(agentRun.id, id)),
            })
          ),
          Effect.withSpan("RunStore.inThread")
        ),
      linked: (organizationId, harness, externalId) =>
        rows(
          and(
            eq(agentRun.organizationId, organizationId),
            eq(agentRun.harness, harness),
            eq(agentRun.externalId, externalId)
          )
        ).pipe(Effect.withSpan("RunStore.linked")),
      touch: (organizationId, harness, externalId, at) =>
        Effect.promise(() =>
          db
            .update(agentRun)
            .set({ updatedAt: at })
            .where(
              and(
                eq(agentRun.organizationId, organizationId),
                eq(agentRun.harness, harness),
                eq(agentRun.externalId, externalId)
              )
            )
            .returning({ id: agentRun.id })
        ).pipe(
          Effect.map(Arr.isNonEmptyReadonlyArray),
          Effect.withSpan("RunStore.touch")
        ),
      events,
      eventsOf,
      append,
      attach: (runId, external) =>
        Effect.promise(() =>
          db
            .update(agentRun)
            .set({ externalId: external.id, externalUrl: external.url })
            .where(eq(agentRun.id, runId))
        ).pipe(Effect.asVoid, Effect.withSpan("RunStore.attach")),
      recordDeliveries: (runId, deliveries) =>
        Arr.isEmptyReadonlyArray(deliveries)
          ? Effect.void
          : Effect.promise(() =>
              db
                .update(agentRun)
                .set({
                  deliveries: sql`coalesce(${agentRun.deliveries}, '[]'::jsonb) || ${JSON.stringify(
                    encodeDeliveries(deliveries)
                  )}::jsonb`,
                })
                .where(eq(agentRun.id, runId))
            ).pipe(Effect.asVoid, Effect.withSpan("RunStore.recordDeliveries")),
      reply: (runId, reply) =>
        Effect.promise(() =>
          db.update(agentRun).set({ reply }).where(eq(agentRun.id, runId))
        ).pipe(Effect.asVoid, Effect.withSpan("RunStore.reply")),
      stop: (runId) =>
        Effect.promise(() =>
          db
            .update(agentRun)
            .set({ watch: false, leaseUntil: null, leaseOwner: null })
            .where(eq(agentRun.id, runId))
        ).pipe(Effect.asVoid, Effect.withSpan("RunStore.stop")),
      wake: (runId) =>
        Effect.promise(() =>
          db
            .update(agentRun)
            .set({ watch: true, leaseUntil: null, leaseOwner: null })
            .where(
              and(
                eq(agentRun.id, runId),
                notInArray(agentRun.state, [...FINAL_STATES])
              )
            )
        ).pipe(
          Effect.zipRight(runWake.nudge),
          Effect.withSpan("RunStore.wake")
        ),
      claim,
      renew: (runId, owner, lease) =>
        Effect.flatMap(later(lease), (until) =>
          Effect.promise(() =>
            db
              .update(agentRun)
              .set({ leaseUntil: until })
              .where(
                and(eq(agentRun.id, runId), eq(agentRun.leaseOwner, owner))
              )
              .returning({ id: agentRun.id })
          )
        ).pipe(
          Effect.map(Arr.isNonEmptyReadonlyArray),
          Effect.withSpan("RunStore.renew")
        ),
      release: (runId, owner, watch) =>
        Effect.promise(() =>
          db
            .update(agentRun)
            .set({ watch, leaseOwner: null, leaseUntil: null })
            .where(and(eq(agentRun.id, runId), eq(agentRun.leaseOwner, owner)))
        ).pipe(Effect.asVoid, Effect.withSpan("RunStore.release")),
    });
  })
);
