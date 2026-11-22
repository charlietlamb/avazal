import { PastMatchStoreLive } from "@avazal/ambient/repositories/past-match-store";
import { TriggerStoreLive } from "@avazal/ambient/repositories/trigger-store";
import { TriggerMatchesLive } from "@avazal/ambient/services/dispatch/trigger-dispatch";
import { PastMatchesLive } from "@avazal/ambient/services/past-matches";
import { TriggersLive } from "@avazal/ambient/services/triggers";
import { Layer } from "effect";

export const AmbientLive = Layer.mergeAll(
  TriggersLive,
  PastMatchesLive.pipe(Layer.provide(PastMatchStoreLive))
).pipe(Layer.provideMerge(TriggerStoreLive));

export const withTriggerDispatch = <A, E, R>(features: Layer.Layer<A, E, R>) =>
  TriggerMatchesLive.pipe(Layer.provideMerge(features));
