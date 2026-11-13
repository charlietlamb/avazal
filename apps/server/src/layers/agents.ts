import { HarnessKeysLive } from "@avazal/agents/repositories/harness-keys";
import { RunStoreLive } from "@avazal/agents/repositories/run-store";
import { HarnessesLive } from "@avazal/agents/services/harnesses";
import { RunControlLive } from "@avazal/agents/services/run-control";
import { RunFeedLive } from "@avazal/agents/services/run-feed";
import { Layer } from "effect";

export const AgentsLive = Layer.mergeAll(RunControlLive, RunFeedLive).pipe(
  Layer.provideMerge(Layer.mergeAll(HarnessKeysLive, RunStoreLive)),
  Layer.provideMerge(HarnessesLive)
);
