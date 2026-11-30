import { LabelStoreLive } from "@avazal/ambient/repositories/label-store";
import { TriggerBacklogStoreLive } from "@avazal/ambient/repositories/trigger-backlog";
import { TriggerStoreLive } from "@avazal/ambient/repositories/trigger-store";
import { AmbientLabelsLive } from "@avazal/ambient/services/labels";
import { Layer } from "effect";
import { ChatArrivalsLive } from "../../repositories/ambient/chat-arrivals";
import { AmbientClassifierLive } from "./ambient-classifier";
import { SameThingLive } from "./same-thing";

export const AmbientAiLive = Layer.mergeAll(
  AmbientClassifierLive,
  SameThingLive
).pipe(
  Layer.provide(ChatArrivalsLive),
  Layer.provideMerge(AmbientLabelsLive),
  Layer.provide(
    Layer.mergeAll(LabelStoreLive, TriggerBacklogStoreLive, TriggerStoreLive)
  )
);
