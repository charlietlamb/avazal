import { TriggerStoreLive } from "@avazal/ambient/repositories/trigger-store";
import { TriggerMatchesLive } from "@avazal/ambient/services/dispatch/trigger-dispatch";
import { TriggersLive } from "@avazal/ambient/services/triggers";
import { Layer } from "effect";

export const AmbientLive = TriggersLive.pipe(
  Layer.provideMerge(TriggerStoreLive)
);

export const withTriggerDispatch = <A, E, R>(features: Layer.Layer<A, E, R>) =>
  TriggerMatchesLive.pipe(Layer.provideMerge(features));
