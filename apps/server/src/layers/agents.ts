import { HarnessKeysLive } from "@avazal/agents/repositories/harness-keys";
import { RunStoreLive } from "@avazal/agents/repositories/run-store";
import { HarnessesLive } from "@avazal/agents/services/harnesses";
import { RunControlLive } from "@avazal/agents/services/run-control";
import { RunFeedLive } from "@avazal/agents/services/run-feed";
import { RunLinksLive } from "@avazal/agents/services/run-links";
import { Layer } from "effect";
import { RunSlackLive } from "@/agents/run-slack";

export const AgentsLive = Layer.mergeAll(RunFeedLive, RunLinksLive).pipe(
  Layer.provideMerge(Layer.mergeAll(HarnessKeysLive, RunStoreLive)),
  Layer.provideMerge(HarnessesLive)
);

export const withRunControl = <A, E, R>(features: Layer.Layer<A, E, R>) =>
  RunControlLive.pipe(
    Layer.provideMerge(RunSlackLive),
    Layer.provideMerge(features)
  );
