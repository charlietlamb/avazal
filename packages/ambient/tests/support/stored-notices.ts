import { ReminderChangesLive } from "@avazal/chat/services/reminder-changes";
import { Effect, Layer } from "effect";
import { AmbientQueue } from "../../src/ports/ambient-queue";
import { ReceiptStoreLive } from "../../src/repositories/receipt-store";
import { AmbientNoticesLive } from "../../src/services/notices/notices";

export const StoredNoticesLive = AmbientNoticesLive.pipe(
  Layer.provide(
    Layer.mergeAll(
      ReceiptStoreLive,
      ReminderChangesLive,
      Layer.succeed(AmbientQueue, { enqueue: () => Effect.void })
    )
  )
);
