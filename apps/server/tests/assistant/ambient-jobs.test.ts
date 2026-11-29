import { describe, expect, test } from "bun:test";
import {
  AmbientJob,
  ambientGroupOf,
  DeliverNotice,
  FireTrigger,
  RefreshHome,
  RunAssistantCall,
  RunReaction,
  TriggerTick,
} from "@avazal/ambient/domain/jobs";
import { AmbientQueue } from "@avazal/ambient/ports/ambient-queue";
import { AssistantHome } from "@avazal/ambient/services/assistant/assistant-home";
import { NoticeDelivery } from "@avazal/ambient/services/notices/deliver-notice";
import { TriggerTicker } from "@avazal/ambient/services/trigger-ticker";
import { type Envelope, JobQueue } from "@avazal/jobs";
import {
  Arbitrary,
  Array as Arr,
  Effect,
  FastCheck,
  Layer,
  Schema,
} from "effect";
import {
  AmbientJobs,
  AmbientJobsLive,
  AmbientQueueLive,
} from "../../src/assistant/ambient-jobs";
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
    Layer.succeed(NoticeDelivery, { deliver: record("DeliverNotice") }),
    Layer.succeed(TriggerTicker, {
      tick: Effect.as(record("TriggerTick")(), 0),
    })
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
    ]);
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
      "TriggerTick",
    ]);
  });
});
