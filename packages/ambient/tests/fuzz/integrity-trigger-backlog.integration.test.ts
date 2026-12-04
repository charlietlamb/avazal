import { expect } from "bun:test";
import { RunStore } from "@avazal/agents/repositories/run-store";
import { Billing, billingOff } from "@avazal/billing/ports/billing";
import { Database } from "@avazal/db/client";
import { agentRun, triggerMatch } from "@avazal/db/schema";
import { seedOrganization } from "@avazal/db/testing/fixtures";
import { retryingEnqueue } from "@avazal/jobs/retry-enqueue";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import {
  type TriggerDraft,
  whenOf,
} from "@avazal/schema/ambient/triggers/trigger";
import { makeBrandedId } from "@avazal/schema/ids/make-id";
import type { Member } from "@avazal/schema/principal";
import { REQUEUE_CHUNK } from "@avazal/triggers/backlog/trigger-backlog";
import { ANY } from "@avazal/triggers/schema/selection";
import { and, eq, isNull } from "drizzle-orm";
import { Array as Arr, Effect, Exit, Layer, Option, Schema } from "effect";
import {
  ambientDedupOf,
  ambientGroupOf,
  FireTrigger,
  RouteRun,
} from "../../src/domain/jobs";
import type { TriggerFacts } from "../../src/domain/triggers/match";
import { AmbientQueue } from "../../src/ports/ambient-queue";
import { TriggerBacklogStoreLive } from "../../src/repositories/trigger-backlog";
import { TriggerStore } from "../../src/repositories/trigger-store";
import { AmbientLabels, AmbientLabelsLive } from "../../src/services/labels";
import {
  TriggerBacklog,
  TriggerBacklogLive,
} from "../../src/services/trigger-backlog";
import { TriggerMatches } from "../../src/services/trigger-matches";
import {
  TriggerTicker,
  TriggerTickerLive,
} from "../../src/services/trigger-ticker";
import { label } from "../label-fixture";
import { EffectsTestLive, queue, resetFakes } from "../support/effects-harness";
import { liveScope } from "./integrity-live-scope";

const AGED = new Date(Date.now() - 5 * 60_000);
const FACTS: TriggerFacts = {
  events: ["message"],
  mentioned: [],
  where: [],
  from: [],
};

const Entitled = Layer.succeed(
  Billing,
  Billing.of({
    ...billingOff("tests"),
    entitled: () => Effect.succeed(true),
  })
);

const QueuedMatches = Layer.effect(
  TriggerMatches,
  Effect.map(AmbientQueue, (ambient) =>
    TriggerMatches.of({
      onMatch: ({ trigger, ...matched }) =>
        Effect.orDie(
          retryingEnqueue(() =>
            ambient.enqueue([
              {
                _tag: "FireTrigger",
                triggerId: trigger.id,
                fired: { _tag: "Matched", ...matched },
              },
            ])
          )
        ),
    })
  )
);

const BacklogTestLive = Layer.mergeAll(
  TriggerTickerLive,
  AmbientLabelsLive,
  QueuedMatches
).pipe(
  Layer.provideMerge(TriggerBacklogLive),
  Layer.provideMerge(TriggerBacklogStoreLive),
  Layer.provideMerge(Entitled),
  Layer.provideMerge(EffectsTestLive)
);

const draft: TriggerDraft = {
  name: "Bugs",
  scope: "personal",
  when: whenOf({
    _tag: "Message",
    events: ANY,
    conditions: [{ fieldId: "type", op: { _tag: "Is", values: ["bug"] } }],
  }),
  agent: { _tag: "Avazal" },
  prompt: "Find the cause.",
  routes: [],
};

const exec = <A>(run: (db: typeof Database.Service) => Promise<A>) =>
  Effect.flatMap(Database, (db) => Effect.promise(() => run(db)));

const tick = Effect.flatMap(TriggerTicker, (ticker) => ticker.tick);

const requeuedFor = (key: string) =>
  queue.enqueued.filter(({ job }) =>
    job._tag === "FireTrigger"
      ? job.triggerId === key
      : job._tag === "RouteRun" && job.runId === key
  );

const sweptFor = (key: string) =>
  Effect.gen(function* () {
    queue.enqueued.length = 0;
    yield* tick;
    return requeuedFor(key);
  });

const matchIn = (slug: string, messageId: string) =>
  Effect.gen(function* () {
    const owner = yield* seedOrganization(slug);
    const target = yield* Effect.flatMap(TriggerStore, (store) =>
      store.insert(owner, draft)
    );
    const record = Effect.flatMap(AmbientLabels, (labels) =>
      labels.record({
        organizationId: owner.organizationId,
        label: label({
          message: {
            source: "chat",
            conversationId: "chcv_backlog",
            id: messageId,
          },
          type: "bug",
        }),
        threadId: null,
        candidates: { prompts: [], topics: [], triggers: [target] },
        facts: FACTS,
      })
    );
    const age = exec((db) =>
      db
        .update(triggerMatch)
        .set({ createdAt: AGED })
        .where(eq(triggerMatch.triggerId, target.id))
    );
    return { owner, target, record, age };
  });

const finishedRun = (member: Member, triggerId: string) =>
  Effect.gen(function* () {
    const store = yield* RunStore;
    const runId = yield* makeBrandedId(AgentRunId, "arun");
    const created = Option.getOrThrow(
      yield* store.create({
        id: runId,
        organizationId: member.organizationId,
        requesterUserId: member.userId,
        connectionId: null,
        access: "key" as const,
        harness: "fake" as const,
        title: "Route the report",
        target: null,
        state: "working" as const,
        externalId: null,
        externalUrl: null,
        source: { _tag: "Direct" as const },
        bound: false,
        cursor: null,
      })
    );
    yield* exec((db) =>
      db
        .update(agentRun)
        .set({ triggerId, routes: [], state: "done", lastSeq: 4 })
        .where(eq(agentRun.id, created.id))
    );
    const job = Schema.decodeSync(RouteRun)({
      _tag: "RouteRun",
      organizationId: member.organizationId,
      runId,
      seq: 4,
    });
    const age = exec((db) =>
      db
        .update(agentRun)
        .set({ updatedAt: AGED })
        .where(eq(agentRun.id, created.id))
    );
    return { job, age };
  });

const STANDARD_BUG = {
  sensitivity: "standard",
  typeP: 0.9,
  aboutP: null,
} as const;

liveScope(BacklogTestLive, 90_000)(
  "the trigger tick recovers lost jobs",
  (it) => {
    it.effect(
      "a matched trigger whose hand-off fails every retry is re-queued by the tick once, under its original dedup key",
      () =>
        Effect.gen(function* () {
          yield* resetFakes;
          const { target, record, age } = yield* matchIn(
            "bl-match-lost",
            "1.000201"
          );
          queue.down = true;
          expect(Exit.isFailure(yield* Effect.exit(record))).toBe(true);
          queue.down = false;
          expect(yield* sweptFor(target.id)).toEqual([]);

          yield* age;
          const fire = Schema.decodeSync(FireTrigger)({
            _tag: "FireTrigger",
            triggerId: target.id,
            fired: {
              _tag: "Matched",
              conversationId: "chcv_backlog",
              messageId: "1.000201",
              score: STANDARD_BUG,
            },
          });
          expect(yield* sweptFor(target.id)).toEqual([
            {
              job: fire,
              group: ambientGroupOf(fire),
              id: ambientDedupOf(fire, 0, (key) => key).id,
            },
          ]);
          expect(yield* sweptFor(target.id)).toEqual([]);
        })
    );

    it.effect("a matched trigger that was handed off is never re-queued", () =>
      Effect.gen(function* () {
        yield* resetFakes;
        const { target, record, age } = yield* matchIn(
          "bl-match-kept",
          "1.000202"
        );
        yield* record;
        expect(requeuedFor(target.id)).toHaveLength(1);
        yield* age;
        expect(yield* sweptFor(target.id)).toEqual([]);
      })
    );

    it.effect(
      "a full chunk of matches that can never be sent is settled, so a lost match behind it is still re-queued",
      () =>
        Effect.gen(function* () {
          yield* resetFakes;
          const { owner, target, record, age } = yield* matchIn(
            "bl-match-unsendable",
            "1.000203"
          );
          queue.down = true;
          expect(Exit.isFailure(yield* Effect.exit(record))).toBe(true);
          queue.down = false;
          yield* age;
          yield* exec((db) =>
            db.insert(triggerMatch).values(
              Arr.makeBy(REQUEUE_CHUNK, (n) => ({
                triggerId: target.id,
                messageSource: "chat",
                conversationId: `legacy-${n}`,
                messageId: `9.${n}`,
                organizationId: owner.organizationId,
                createdAt: new Date(AGED.getTime() - 60_000),
              }))
            )
          );

          const swept = [
            ...(yield* sweptFor(target.id)),
            ...(yield* sweptFor(target.id)),
          ];
          expect(swept.map(({ job }) => job)).toEqual([
            Schema.decodeSync(FireTrigger)({
              _tag: "FireTrigger",
              triggerId: target.id,
              fired: {
                _tag: "Matched",
                conversationId: "chcv_backlog",
                messageId: "1.000203",
                score: STANDARD_BUG,
              },
            }),
          ]);
          const unsettled = yield* exec((db) =>
            db
              .select({ messageId: triggerMatch.messageId })
              .from(triggerMatch)
              .where(
                and(
                  eq(triggerMatch.triggerId, target.id),
                  isNull(triggerMatch.queuedAt)
                )
              )
          );
          expect(unsettled).toEqual([]);
        })
    );

    it.effect(
      "a finished trigger run whose RouteRun enqueue fails every retry is re-queued by the tick once",
      () =>
        Effect.gen(function* () {
          yield* resetFakes;
          const owner = yield* seedOrganization("bl-route-lost");
          const target = yield* Effect.flatMap(TriggerStore, (store) =>
            store.insert(owner, draft)
          );
          const { job, age } = yield* finishedRun(owner, target.id);
          const backlog = yield* TriggerBacklog;
          queue.down = true;
          expect(
            Exit.isFailure(yield* Effect.exit(backlog.enqueue([job])))
          ).toBe(true);
          queue.down = false;
          expect(yield* sweptFor(job.runId)).toEqual([]);

          yield* age;
          expect((yield* sweptFor(job.runId)).map((sent) => sent.job)).toEqual([
            job,
          ]);
          expect(yield* sweptFor(job.runId)).toEqual([]);
        })
    );

    it.effect(
      "a finished trigger run whose RouteRun was queued is never re-queued",
      () =>
        Effect.gen(function* () {
          yield* resetFakes;
          const owner = yield* seedOrganization("bl-route-kept");
          const target = yield* Effect.flatMap(TriggerStore, (store) =>
            store.insert(owner, draft)
          );
          const { job, age } = yield* finishedRun(owner, target.id);
          yield* Effect.flatMap(TriggerBacklog, (backlog) =>
            backlog.enqueue([job])
          );
          yield* age;
          expect(yield* sweptFor(job.runId)).toEqual([]);
        })
    );
  }
);
