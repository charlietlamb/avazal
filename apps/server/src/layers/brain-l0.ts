import { ReceiptStoreLive } from "@avazal/ambient/repositories/receipt-store";
import { TrackingNoop } from "@avazal/ambient/services/assistant/tracking";
import { NoticeDeliveryLive } from "@avazal/ambient/services/notices/deliver-notice";
import { NoticeViewsLive } from "@avazal/ambient/services/notices/notice-views";
import { Layer } from "effect";
import { ReactionRunsNoop } from "../assistant/run-reaction";

export const BrainL0Live = Layer.mergeAll(
  TrackingNoop,
  NoticeDeliveryLive.pipe(
    Layer.provide(Layer.mergeAll(ReceiptStoreLive, NoticeViewsLive))
  ),
  ReactionRunsNoop
);
