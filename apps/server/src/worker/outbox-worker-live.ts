import { Outbox } from "@avazal/mail/services/outbox/outbox";
import { OutboxQueue } from "@avazal/mail/services/outbox/outbox-queue";
import { Effect, Layer } from "effect";
import { workerWarmUp } from "./warm-up";

export const OutboxWorkerLive = Layer.scopedDiscard(
  Effect.gen(function* () {
    const queue = yield* OutboxQueue;
    const outbox = yield* Outbox;
    const warmUp = yield* workerWarmUp;
    yield* Effect.forkScoped(
      Effect.delay(queue.consume(outbox.deliver), warmUp)
    );
    yield* Effect.logInfo("outbox worker polling");
  })
);
