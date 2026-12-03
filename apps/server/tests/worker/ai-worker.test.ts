import { expect } from "bun:test";
import { AmbientClassifier } from "@avazal/ai/services/ambient/ambient-classifier";
import { Classifier } from "@avazal/ai/services/classification/classify";
import { DraftReply } from "@avazal/ai/services/drafts/draft-reply";
import { AiQueue } from "@avazal/ai/services/queue/ai-queue";
import type { Delivery, JobQueueShape, Outcome } from "@avazal/jobs";
import { it } from "@avazal/testing/effect-test";
import { Effect, Layer, Ref } from "effect";
import { AiWorkerLive } from "../../src/worker/ai-worker-live";

process.env.WORKER_WARM_UP_SECONDS = "0";

const delivery = (job: object): Delivery => ({
  body: JSON.stringify(job),
  groupId: "group",
  receiveCount: 1,
});

const lane = (
  deliveries: readonly Delivery[],
  outcomes: Ref.Ref<readonly string[]>
): JobQueueShape => ({
  consume: (handle) =>
    Effect.forEach(
      deliveries,
      (next) =>
        handle(next).pipe(
          Effect.exit,
          Effect.flatMap((exit) =>
            Ref.update(outcomes, (seen) => [
              ...seen,
              exit._tag === "Success"
                ? (exit.value satisfies Outcome)._tag
                : "Died",
            ])
          )
        ),
      { discard: true }
    ),
  send: () => Effect.void,
  sendBatch: () => Effect.void,
});

const destroyed = Effect.die({ _tag: "KeyDestroyed", keyId: "key" });

it.effect("ai worker finishes jobs whose key scope was destroyed", () =>
  Effect.gen(function* () {
    const outcomes = yield* Ref.make<readonly string[]>([]);
    const realtime = lane(
      [
        delivery({
          _tag: "Classify",
          accountId: "macc_one",
          messageId: "mmsg_one",
        }),
        delivery({
          _tag: "ClassifyChat",
          organizationId: "org",
          conversationId: "chcv_one",
          messageId: "1700000000.000100",
        }),
        delivery({
          _tag: "Draft",
          accountId: "macc_one",
          threadId: "thread",
          messageId: "mmsg_one",
        }),
      ],
      outcomes
    );
    yield* Effect.scoped(
      Effect.gen(function* () {
        yield* Layer.build(
          AiWorkerLive.pipe(
            Layer.provide(
              Layer.mergeAll(
                Layer.succeed(AiQueue, {
                  realtime,
                  backfill: lane([], outcomes),
                }),
                Layer.succeed(
                  Classifier,
                  Classifier.of({
                    classify: () => destroyed,
                    classifyAttempt: () => destroyed,
                  })
                ),
                Layer.succeed(
                  AmbientClassifier,
                  AmbientClassifier.of({
                    classifyAttempt: () => destroyed,
                    reactAttempt: () => destroyed,
                  })
                ),
                Layer.succeed(
                  DraftReply,
                  DraftReply.of({ run: () => destroyed })
                )
              )
            )
          )
        );
        yield* Effect.yieldNow();
      })
    );
    expect(yield* Ref.get(outcomes)).toEqual(["Done", "Done", "Done"]);
  })
);
