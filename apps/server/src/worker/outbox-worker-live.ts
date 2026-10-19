import { Outbox } from "@avazal/mail/outbox";
import { OutboxQueue } from "@avazal/mail/outbox-queue";
import { Effect, Layer } from "effect";

export const OutboxWorkerLive = Layer.scopedDiscard(
  Effect.gen(function* () {
    const queue = yield* OutboxQueue;
    const outbox = yield* Outbox;
    yield* Effect.forkScoped(queue.consume(outbox.deliver));
    yield* Effect.logInfo("outbox worker polling");
  })
);
