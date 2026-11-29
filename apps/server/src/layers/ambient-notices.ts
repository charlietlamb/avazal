import { ReceiptStoreLive } from "@avazal/ambient/repositories/receipt-store";
import { AmbientNoticesLive } from "@avazal/ambient/services/notices/notices";
import { ReminderChangesLive } from "@avazal/chat/services/reminder-changes";
import { Layer } from "effect";
import { AmbientQueueLive } from "../assistant/ambient-jobs";

export const AmbientNoticesServerLive = AmbientNoticesLive.pipe(
  Layer.provideMerge(
    Layer.mergeAll(ReceiptStoreLive, ReminderChangesLive, AmbientQueueLive)
  )
);
