import { HarnessKeysLive } from "@avazal/agents/repositories/harness-keys";
import { RunStoreLive } from "@avazal/agents/repositories/run-store";
import { HarnessesLive } from "@avazal/agents/services/harnesses";
import { RunControlLive } from "@avazal/agents/services/run-control";
import { RunFeedLive } from "@avazal/agents/services/run-feed";
import { RunImportsLive } from "@avazal/agents/services/run-imports";
import { RunLinksLive } from "@avazal/agents/services/run-links";
import { Layer } from "effect";
import { RunAccessLive } from "@/agents/run-access";
import { RunSlackLive } from "@/agents/run-slack";

export const AgentsLive = Layer.mergeAll(
  RunFeedLive,
  RunImportsLive,
  RunLinksLive
).pipe(
  Layer.provideMerge(Layer.mergeAll(HarnessKeysLive, RunStoreLive)),
  Layer.provideMerge(HarnessesLive)
);

export const withRunControl = <A, E, R>(features: Layer.Layer<A, E, R>) =>
  RunControlLive.pipe(
    Layer.provideMerge(Layer.merge(RunSlackLive, RunAccessLive)),
    Layer.provideMerge(features)
  );
