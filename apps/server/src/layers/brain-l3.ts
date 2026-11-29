import { TrackingReplyLive } from "@avazal/ai/services/tracking/tracking-reply";
import { ReceiptStoreLive } from "@avazal/ambient/repositories/receipt-store";
import { DraftSendLive } from "@avazal/ambient/services/assistant/draft-send";
import { ShipmentsLive } from "@avazal/ambient/services/assistant/shipments";
import { Layer } from "effect";
import { TrackingFactsLive } from "../assistant/tracking-facts";
import { AmbientNoticesServerLive } from "./ambient-notices";

export const BrainL3Live = Layer.mergeAll(
  DraftSendLive.pipe(Layer.provide(ReceiptStoreLive)),
  ShipmentsLive.pipe(
    Layer.provide(TrackingReplyLive.pipe(Layer.provide(TrackingFactsLive))),
    Layer.provide(AmbientNoticesServerLive)
  )
);
