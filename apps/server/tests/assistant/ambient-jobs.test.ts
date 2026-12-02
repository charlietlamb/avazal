import { describe, expect, test } from "bun:test";
import {
  AmbientJob,
  ambientDedupOf,
  ambientGroupOf,
  DeliverNotice,
  DescribeInDm,
  FireTrigger,
  RefreshHome,
  RouteRun,
  RunAssistantCall,
  RunReaction,
  TrackRun,
  TriggerTick,
  UnfurlLinks,
} from "@avazal/ambient/domain/jobs";
import { AmbientQueue } from "@avazal/ambient/ports/ambient-queue";
import { AssistantHome } from "@avazal/ambient/services/assistant/assistant-home";
import { TrackingVerbs } from "@avazal/ambient/services/assistant/tracking-live";
import { TriggerDispatch } from "@avazal/ambient/services/dispatch/trigger-dispatch";
import { TriggerRoutes } from "@avazal/ambient/services/dispatch/trigger-routes";
import { NoticeDelivery } from "@avazal/ambient/services/notices/deliver-notice";
import { TriggerTicker } from "@avazal/ambient/services/trigger-ticker";
import { type Envelope, JobQueue, JobQueueError } from "@avazal/jobs";
import { dedupHash } from "@avazal/jobs/dedup-hash";
import { AskAction } from "@avazal/schema/agents/runs/events";
import { Fired } from "@avazal/schema/ambient/triggers/fired";
import { TriggerDraft } from "@avazal/schema/ambient/triggers/trigger";
import { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import { UserId } from "@avazal/schema/principal";
import {
  Arbitrary,
  Array as Arr,
  Clock,
  Effect,
  Exit,
  FastCheck,
  Layer,
  Schema,
  TestClock,
  TestContext,
} from "effect";
import {
  AmbientJobs,
  AmbientJobsLive,
  AmbientQueueLive,
} from "../../src/assistant/ambient-jobs";
import { DmDescribe } from "../../src/assistant/dm-describe";
import { LinkUnfurls } from "../../src/assistant/link-unfurls";
import { AssistantCalls } from "../../src/assistant/run-assistant-call";
import { ReactionRuns } from "../../src/assistant/run-reaction";

const sampleOf = <A, I>(schema: Schema.Schema<A, I>) =>
  FastCheck.sample(Arbitrary.make(schema), 1);

const JOBS: readonly AmbientJob[] = [
  ...sampleOf(RefreshHome),
  ...sampleOf(RunAssistantCall),
  ...sampleOf(RunReaction),
  ...sampleOf(DeliverNotice),
  ...sampleOf(FireTrigger),
  ...sampleOf(TriggerTick),
  ...sampleOf(TrackRun),
  ...sampleOf(DescribeInDm),
  ...sampleOf(RouteRun),
  ...sampleOf(UnfurlLinks),
];

const decodeBody = Schema.decodeUnknownSync(Schema.parseJson(AmbientJob));
const encodeBody = Schema.encodeSync(Schema.parseJson(AmbientJob));

const recordingQueue = (sent: Envelope[]) =>
  Layer.succeed(JobQueue, {
    consume: () => Effect.void,
    send: (envelope) => Effect.asVoid(Effect.sync(() => sent.push(envelope))),
    sendBatch: (envelopes) =>
      Effect.asVoid(Effect.sync(() => sent.push(...envelopes))),
  });

const TRIGGER_GROUP = /^trg_/;

const recordingHandlers = (handled: string[]) => {
  const record = (name: string) => () =>
    Effect.asVoid(Effect.sync(() => handled.push(name)));
  return Layer.mergeAll(
    Layer.succeed(AssistantHome, { refresh: record("RefreshHome") }),
    Layer.succeed(AssistantCalls, { run: record("RunAssistantCall") }),
    Layer.succeed(ReactionRuns, { run: record("RunReaction") }),
    Layer.succeed(NoticeDelivery, {
      deliver: record("DeliverNotice"),
      blocked: () => Effect.succeedNone,
    }),
    Layer.succeed(TriggerDispatch, {
      fire: () => Effect.as(record("FireTrigger")(), true),
    }),
    Layer.succeed(TriggerTicker, {
      tick: Effect.as(record("TriggerTick")(), 0),
    }),
    Layer.succeed(TrackingVerbs, {
      release: () => Effect.void,
      watch: () => Effect.void,
      done: () => Effect.void,
      settled: record("TrackRun"),
      refused: () => Effect.void,
    }),
    Layer.succeed(DmDescribe, { run: record("DescribeInDm") }),
    Layer.succeed(TriggerRoutes, { route: record("RouteRun") }),
    Layer.succeed(LinkUnfurls, { unfurl: record("UnfurlLinks") })
  );
};

describe("AmbientQueue", () => {
  test("sends every job tag in its own group with a body that decodes back", async () => {
    const sent: Envelope[] = [];
    await Effect.runPromise(
      Effect.flatMap(AmbientQueue, (queue) => queue.enqueue(JOBS)).pipe(
        Effect.provide(
          AmbientQueueLive.pipe(Layer.provide(recordingQueue(sent)))
        )
      )
    );

    expect(Arr.map(sent, ({ groupId }) => groupId)).toEqual(
      Arr.map(JOBS, ambientGroupOf)
    );
    expect(Arr.map(sent, ({ body }) => encodeBody(decodeBody(body)))).toEqual(
      Arr.map(JOBS, (job) => encodeBody(job))
    );
  });

  test("bodies queued before RouteRun existed still decode", () => {
    const bodies = [
      '{"_tag":"TrackRun","organizationId":"org_a","runId":"arun_a","seq":3}',
      '{"_tag":"TriggerTick"}',
    ];
    expect(bodies.map((body) => encodeBody(decodeBody(body)))).toEqual(bodies);
  });

  test("sends the jobs in one batch and fails when the queue refuses them", async () => {
    const batches: (readonly Envelope[])[] = [];
    const refusing = Layer.succeed(JobQueue, {
      consume: () => Effect.void,
      send: () => Effect.void,
      sendBatch: (envelopes) =>
        Effect.sync(() => batches.push(envelopes)).pipe(
          Effect.zipRight(
            Effect.fail(
              new JobQueueError({ reason: "queue down", cause: null })
            )
          )
        ),
    });
    const exit = await Effect.runPromiseExit(
      Effect.flatMap(AmbientQueue, (queue) => queue.enqueue(JOBS)).pipe(
        Effect.provide(AmbientQueueLive.pipe(Layer.provide(refusing)))
      )
    );

    expect(batches.map((envelopes) => envelopes.length)).toEqual([JOBS.length]);
    expect(Exit.isFailure(exit)).toBe(true);
  });

  test("groups by member, receipt, trigger and tick", () => {
    expect(
      Arr.map(JOBS, (job) => [job._tag, ambientGroupOf(job).split(":")[0]])
    ).toEqual([
      ["RefreshHome", "home"],
      ["RunAssistantCall", "assistant"],
      ["RunReaction", "assistant"],
      ["DeliverNotice", "notice"],
      ["FireTrigger", expect.stringMatching(TRIGGER_GROUP)],
      ["TriggerTick", "trigger-tick"],
      ["TrackRun", "run"],
      ["DescribeInDm", "assistant"],
      ["RouteRun", "run"],
      ["UnfurlLinks", "unfurl"],
    ]);
  });
});

const [refresh] = sampleOf(RefreshHome);
const [call] = sampleOf(RunAssistantCall);
const [reaction] = sampleOf(RunReaction);
const [notice] = sampleOf(DeliverNotice);
const [{ triggerId }] = sampleOf(FireTrigger);
const fire = { _tag: "FireTrigger", triggerId } as const;
const [tick] = sampleOf(TriggerTick);
const [track] = sampleOf(TrackRun);
const [routed] = sampleOf(RouteRun);
const SLOT = new Date(1_764_000_000_000);
const keyOf = (key: string) => key;
const SAVED_DRAFT = Schema.decodeUnknownSync(TriggerDraft)({
  name: "Bug acks",
  scope: "personal",
  when: {
    _tag: "Message",
    conditions: [{ fieldId: "type", op: { _tag: "Is", values: ["bug"] } }],
  },
  agent: { _tag: "Avazal" },
  prompt: "Say we're on it.",
});

describe("ambientDedupOf", () => {
  test("a DM describe is keyed by its message and click, so a Slack retry runs once", () => {
    const [describe] = sampleOf(DescribeInDm);
    const message = {
      ...describe,
      step: { _tag: "Describe", text: "x" },
    } as const;
    const { clickId: _clickId, ...typed } = message;
    expect(ambientDedupOf(typed, 0, keyOf)).toEqual(
      ambientDedupOf(
        { ...typed, step: { _tag: "Describe", text: "y" } },
        9,
        keyOf
      )
    );
    expect(ambientDedupOf({ ...message, clickId: "1" }, 0, keyOf)).not.toEqual(
      ambientDedupOf({ ...message, clickId: "2" }, 0, keyOf)
    );
    expect(ambientDedupOf({ ...message, clickId: "1" }, 0, keyOf)).not.toEqual(
      ambientDedupOf(typed, 0, keyOf)
    );
  });

  test("a DM Save is keyed by its message alone, so a double click saves once", () => {
    const [describe] = sampleOf(DescribeInDm);
    const save = {
      ...describe,
      step: { _tag: "Save", draft: SAVED_DRAFT },
    } as const;
    expect(ambientDedupOf({ ...save, clickId: "1" }, 0, keyOf)).toEqual(
      ambientDedupOf({ ...save, clickId: "2" }, 0, keyOf)
    );
    expect(ambientDedupOf({ ...save, clickId: "1" }, 0, keyOf)).not.toEqual(
      ambientDedupOf(
        { ...save, ts: ExternalId.make("9.9"), clickId: "1" },
        0,
        keyOf
      )
    );
  });

  test("a notice is keyed by its receipt, the same on either side of a minute", () => {
    expect(ambientDedupOf(notice, 59_999, dedupHash)).toEqual({
      id: notice.receiptId,
    });
    expect(ambientDedupOf(notice, 60_001, dedupHash)).toEqual({
      id: notice.receiptId,
    });
  });

  test("a home refresh is keyed by member and 10-second bucket, delayed to the bucket's end", () => {
    const home = { _tag: "RefreshHome" as const, userId: refresh.userId };
    expect(ambientDedupOf(home, 12_500, keyOf)).toEqual({
      id: `home:${refresh.userId}:1`,
      delaySeconds: 7.5,
    });
    expect(ambientDedupOf(home, 19_999, keyOf).id).toBe(
      ambientDedupOf({ ...home, change: "tracking:7" }, 10_000, keyOf).id
    );
    expect(ambientDedupOf(home, 20_000, keyOf).id).toBe(
      `home:${refresh.userId}:2`
    );
  });

  test("a scheduled fire is keyed by trigger and slot, a match by its message", () => {
    const due = { ...fire, fired: { _tag: "Due" as const, slot: SLOT } };
    expect(ambientDedupOf(due, 0, dedupHash)).toEqual({
      id: `${fire.triggerId}:${SLOT.getTime()}`,
    });
    expect(ambientDedupOf(due, 600_000, dedupHash)).toEqual(
      ambientDedupOf(due, 0, dedupHash)
    );
    const [match] = sampleOf(Fired.members[0]);
    expect(ambientDedupOf({ ...fire, fired: match }, 0, keyOf)).toEqual({
      id: `${fire.triggerId}:${match.conversationId}:${match.messageId}`,
    });
  });

  test("a native fire deduplicates only within its selected revision", () => {
    const due = { ...fire, fired: { _tag: "Due" as const, slot: SLOT } };
    const native = { ...due, nativeRevision: 1 };
    const identity = ambientDedupOf(native, 0, dedupHash);
    expect(ambientDedupOf(native, 600_000, dedupHash)).toEqual(identity);
    expect(ambientDedupOf(due, 0, dedupHash)).not.toEqual(identity);
    expect(
      ambientDedupOf({ ...native, nativeRevision: 2 }, 0, dedupHash)
    ).not.toEqual(identity);
  });

  test("a tick is keyed by its minute", () => {
    expect(ambientDedupOf(tick, 61_000, dedupHash)).toEqual({ id: "tick:1" });
    expect(ambientDedupOf(tick, 119_999, dedupHash)).toEqual({ id: "tick:1" });
  });

  test("a run is tracked once per settled sequence", () => {
    expect(ambientDedupOf(track, 0, dedupHash)).toEqual({
      id: `track:${track.runId}:${track.seq}`,
    });
    expect(ambientDedupOf(track, 600_000, dedupHash)).toEqual(
      ambientDedupOf(track, 0, dedupHash)
    );
    expect(
      ambientDedupOf({ ...track, seq: track.seq + 1 }, 0, dedupHash)
    ).not.toEqual(ambientDedupOf(track, 0, dedupHash));
  });

  test("a run is routed once per settled sequence, apart from its tracking", () => {
    expect(ambientDedupOf(routed, 0, dedupHash)).toEqual({
      id: `route:${routed.runId}:${routed.seq}`,
    });
    expect(
      ambientDedupOf({ ...routed, seq: routed.seq + 1 }, 0, dedupHash)
    ).not.toEqual(ambientDedupOf(routed, 0, dedupHash));
    expect(ambientGroupOf(routed)).toBe(
      ambientGroupOf({ ...routed, _tag: "TrackRun" })
    );
  });

  test("a call is keyed by actor, action and click, a reaction by its event", () => {
    const actorAction = `${call.actor.userId}:${JSON.stringify(Schema.encodeSync(AskAction)(call.action))}`;
    expect(ambientDedupOf({ ...call, clickId: undefined }, 0, keyOf)).toEqual({
      id: actorAction,
    });
    expect(ambientDedupOf({ ...call, clickId: "1.2" }, 0, keyOf)).toEqual({
      id: `${actorAction}:1.2`,
    });
    expect(ambientDedupOf(call, 600_000, dedupHash)).toEqual(
      ambientDedupOf(call, 0, dedupHash)
    );
    expect(ambientDedupOf(reaction, 0, dedupHash)).toEqual(
      ambientDedupOf(reaction, 600_000, dedupHash)
    );
    expect(ambientDedupOf(reaction, 0, keyOf).id).toContain(
      `${reaction.userId}:`
    );
  });
});

interface Change {
  readonly at: number;
  readonly job: AmbientJob;
}

interface Delivery {
  readonly due: number;
  readonly envelope: Envelope;
}

const fifoQueue = (delivered: Delivery[]) => {
  const seen = new Set<string>();
  const deliver = (now: number) => (envelope: Envelope) => {
    if (!seen.has(envelope.deduplicationId)) {
      seen.add(envelope.deduplicationId);
      delivered.push({
        due: now + (envelope.delaySeconds ?? 0) * 1000,
        envelope,
      });
    }
  };
  return Layer.succeed(JobQueue, {
    consume: () => Effect.void,
    send: (envelope) =>
      Effect.flatMap(Clock.currentTimeMillis, (now) =>
        Effect.sync(() => deliver(now)(envelope))
      ),
    sendBatch: (envelopes) =>
      Effect.flatMap(Clock.currentTimeMillis, (now) =>
        Effect.sync(() => envelopes.forEach(deliver(now)))
      ),
  });
};

const deliveries = (changes: readonly Change[]) => {
  const delivered: Delivery[] = [];
  return Effect.flatMap(AmbientQueue, (queue) =>
    Effect.forEach(
      changes,
      ({ at, job }) =>
        TestClock.setTime(at).pipe(Effect.zipRight(queue.enqueue([job]))),
      { discard: true }
    )
  ).pipe(
    Effect.as(delivered),
    Effect.provide(AmbientQueueLive.pipe(Layer.provide(fifoQueue(delivered)))),
    Effect.provide(TestContext.TestContext),
    Effect.runPromise
  );
};

const userOf = (n: number) => UserId.make(`user_${n}`);

const changed = (at: number, userId = refresh.userId): Change => ({
  at,
  job: { _tag: "RefreshHome", userId },
});

const homeOf = ({ envelope }: Delivery) =>
  decodeBody(envelope.body) as RefreshHome;

const shownAt =
  (changes: readonly Change[]) =>
  (delivery: Delivery): number => {
    const { userId } = homeOf(delivery);
    return changes.findLastIndex(
      ({ at, job }) =>
        at <= delivery.due &&
        job._tag === "RefreshHome" &&
        job.userId === userId
    );
  };

describe("AmbientQueue on a FIFO queue", () => {
  test("HM-01: 50 changes in 10 seconds publish once, with the final state", async () => {
    const changes = Arr.makeBy(50, (i) => changed(i * 190));
    const published = await deliveries(changes);

    expect(published).toHaveLength(1);
    expect(published.map(shownAt(changes))).toEqual([49]);
  });

  test("HM-02: changes straddling a bucket edge publish twice, the last one correct", async () => {
    const changes = [8000, 9000, 11_000, 12_000].map((at) => changed(at));
    const published = await deliveries(changes);

    expect(published.map(shownAt(changes))).toEqual([1, 3]);
  });

  test("HM-03: a waiting debounced refresh doesn't delay that member's button click", async () => {
    const click = {
      ...call,
      actor: { ...call.actor, userId: refresh.userId },
    };
    const published = await deliveries([
      changed(1000),
      { at: 1500, job: click },
    ]);
    const [home, clicked] = published.map(({ envelope }) => envelope);

    expect(home?.groupId).not.toBe(clicked?.groupId);
    expect(home?.delaySeconds).toBeGreaterThan(0);
    expect(clicked?.delaySeconds).toBeUndefined();
  });

  test("HM-05: 200 members, 1,000 changes in 60 seconds publish at most once per member per window, each final Home correct", async () => {
    const changes = Arr.makeBy(1000, (i) =>
      changed((i * 7919) % 60_000, userOf(i % 200))
    ).sort((a, b) => a.at - b.at);
    const published = await deliveries(changes);
    const shown = shownAt(changes);
    const window = (delivery: Delivery) => Math.floor(delivery.due / 10_000);

    const perMemberWindow = Arr.groupBy(
      published,
      (delivery) => `${homeOf(delivery).userId}:${window(delivery)}`
    );
    expect(
      Object.values(perMemberWindow).every((group) => group.length === 1)
    ).toBe(true);
    const perWindow = Arr.groupBy(published, (delivery) =>
      String(window(delivery))
    );
    expect(
      Math.max(...Object.values(perWindow).map((group) => group.length))
    ).toBeLessThanOrEqual(200);
    const perMember = Arr.groupBy(
      published,
      (delivery) => homeOf(delivery).userId
    );
    for (const n of Arr.range(0, 199)) {
      const last = changes.findLastIndex(
        ({ job }) => job._tag === "RefreshHome" && job.userId === userOf(n)
      );
      const final = perMember[userOf(n)]?.at(-1);
      expect(final === undefined ? -1 : shown(final)).toBe(last);
    }
  }, 15_000);

  test("SR-04: five Home opens in a second enqueue one undelayed open refresh", async () => {
    const opened = refresh.opened ?? ChatWorkspaceId.make("chws_open");
    const published = await deliveries(
      Arr.makeBy(5, (i) => ({
        at: 2000 + i * 200,
        job: { _tag: "RefreshHome", userId: refresh.userId, opened },
      }))
    );

    expect(published).toHaveLength(1);
    expect(published[0]?.envelope.delaySeconds).toBeUndefined();
  });

  test("the same change enqueued twice refreshes Home once", async () => {
    expect(await deliveries([changed(1000), changed(1000)])).toHaveLength(1);
  });
});

describe("AmbientJobs", () => {
  test("routes each job tag to its one handler", async () => {
    const handled: string[] = [];
    await Effect.runPromise(
      Effect.flatMap(AmbientJobs, (jobs) =>
        Effect.forEach(JOBS, jobs.handle, { discard: true })
      ).pipe(
        Effect.provide(
          AmbientJobsLive.pipe(Layer.provide(recordingHandlers(handled)))
        )
      )
    );

    expect(handled).toEqual([
      "RefreshHome",
      "RunAssistantCall",
      "RunReaction",
      "DeliverNotice",
      "FireTrigger",
      "TriggerTick",
      "TrackRun",
      "DescribeInDm",
      "RouteRun",
      "UnfurlLinks",
    ]);
  });
});
