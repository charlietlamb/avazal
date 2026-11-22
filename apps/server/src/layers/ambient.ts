import { TriggerStoreLive } from "@avazal/ambient/repositories/trigger-store";
import { TriggersLive } from "@avazal/ambient/services/triggers";
import { Layer } from "effect";

export const AmbientLive = TriggersLive.pipe(Layer.provide(TriggerStoreLive));
