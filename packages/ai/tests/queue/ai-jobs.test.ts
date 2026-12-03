import { expect } from "bun:test";
import {
  type LabelArrival,
  LabelArrivals,
} from "@avazal/ambient/ports/label-arrivals";
import type { Delivery } from "@avazal/jobs";
import { it } from "@avazal/testing/effect-test";
import { Effect, Layer, Ref } from "effect";
import {
  AmbientClassifier,
  type ChatClassifyResult,
} from "../../src/services/ambient/ambient-classifier";
import { Classifier } from "../../src/services/classification/classify";
import { DraftReply } from "../../src/services/drafts/draft-reply";
import { runAiJob } from "../../src/services/queue/ai-jobs";

const delivery: Delivery = {
  body: JSON.stringify({
    _tag: "ClassifyChat",
    organizationId: "org",
    conversationId: "chcv_one",
    messageId: "1700000000.000100",
  }),
  groupId: "group",
  receiveCount: 1,
};

const run = (result: ChatClassifyResult, announced: Ref.Ref<LabelArrival[]>) =>
  runAiJob(delivery).pipe(
    Effect.provide(
      Layer.mergeAll(
        Layer.mock(Classifier, {}),
        Layer.mock(DraftReply, {}),
        Layer.succeed(AmbientClassifier, {
          classifyAttempt: () => Effect.succeed(result),
          reactAttempt: () => Effect.succeed(result),
        }),
        Layer.succeed(LabelArrivals, {
          labelled: (arrival) =>
            Ref.update(announced, (seen) => [...seen, arrival]),
        })
      )
    )
  );

it.effect("a labelled chat message is announced to LabelArrivals", () =>
  Effect.gen(function* () {
    const announced = yield* Ref.make<LabelArrival[]>([]);
    yield* run("labelled", announced);
    expect(yield* Ref.get(announced)).toEqual([
      {
        message: {
          source: "chat",
          conversationId: "chcv_one",
          id: "1700000000.000100",
        },
        organizationId: "org",
      },
    ]);
  })
);

it.effect("an unchanged or skipped chat message is not announced", () =>
  Effect.gen(function* () {
    const announced = yield* Ref.make<LabelArrival[]>([]);
    yield* run("unchanged", announced);
    yield* run("skipped", announced);
    expect(yield* Ref.get(announced)).toEqual([]);
  })
);

it.effect("a chat message is classified when nothing listens for labels", () =>
  Effect.gen(function* () {
    yield* runAiJob(delivery).pipe(
      Effect.provide(
        Layer.mergeAll(
          Layer.mock(Classifier, {}),
          Layer.mock(DraftReply, {}),
          Layer.succeed(AmbientClassifier, {
            classifyAttempt: () => Effect.succeed("labelled" as const),
            reactAttempt: () => Effect.succeed("labelled" as const),
          })
        )
      )
    );
  })
);
