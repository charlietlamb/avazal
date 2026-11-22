import { LabelStoreLive } from "@avazal/ambient/repositories/label-store";
import { TriggerStoreLive } from "@avazal/ambient/repositories/trigger-store";
import { AmbientLabelsLive } from "@avazal/ambient/services/labels";
import { Layer } from "effect";
import { ChatArrivalsLive } from "../../repositories/ambient/chat-arrivals";
import { AmbientClassifierLive } from "./ambient-classifier";

export const AmbientAiLive = AmbientClassifierLive.pipe(
  Layer.provide(ChatArrivalsLive),
  Layer.provideMerge(AmbientLabelsLive),
  Layer.provide(Layer.mergeAll(LabelStoreLive, TriggerStoreLive))
);
