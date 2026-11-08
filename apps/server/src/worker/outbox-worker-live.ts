import { Outbox } from "@avazal/mail/services/outbox/outbox";
import { OutboxQueue } from "@avazal/mail/services/outbox/outbox-queue";
import { Effect, Layer } from "effect";

export const OutboxWorkerLive = Layer.scopedDiscard(
  Effect.gen(function* () {
    const queue = yield* OutboxQueue;
    const outbox = yield* Outbox;
    yield* Effect.forkScoped(queue.consume(outbox.deliver));
    yield* Effect.logInfo("outbox worker polling");
  })
);
