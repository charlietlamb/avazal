import { TrackingNoop } from "@avazal/ambient/services/assistant/tracking";
import { NoticeDeliveryNoop } from "@avazal/ambient/services/notices/deliver-notice";
import { Layer } from "effect";
import { ReactionRunsNoop } from "../assistant/run-reaction";

export const BrainL0Live = Layer.mergeAll(
  TrackingNoop,
  NoticeDeliveryNoop,
  ReactionRunsNoop
);
