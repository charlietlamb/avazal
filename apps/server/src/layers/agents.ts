import { HarnessKeysLive } from "@avazal/agents/repositories/harness-keys";
import { RunStoreLive } from "@avazal/agents/repositories/run-store";
import { AsksLive } from "@avazal/agents/services/asks";
import { HarnessesLive } from "@avazal/agents/services/harnesses";
import { RunCaptainsLive } from "@avazal/agents/services/run-captains";
import { RunControlLive } from "@avazal/agents/services/run-control";
import { RunFeedLive } from "@avazal/agents/services/run-feed";
import { RunImportsLive } from "@avazal/agents/services/run-imports";
import { RunLinksLive } from "@avazal/agents/services/run-links";
import { RunUndoLive } from "@avazal/agents/services/run-undo";
import { RunWakeLive } from "@avazal/agents/services/run-wake";
import { Layer } from "effect";
import { RunSettledLive, SettledObserversLive } from "@/agents/run-settled";
import { RunSlackLive } from "@/agents/run-slack";
import { AmbientQueueLive } from "../assistant/ambient-jobs";
import { AmbientNoticesServerLive } from "./ambient-notices";
import { TriggerBacklogServerLive } from "./trigger-backlog";

const RunSettledServerLive = RunSettledLive.pipe(
  Layer.provide(SettledObserversLive),
  Layer.provide(
    Layer.mergeAll(
      AmbientNoticesServerLive,
      AmbientQueueLive,
      TriggerBacklogServerLive
    )
  )
);

export const AgentsLive = Layer.mergeAll(
  RunCaptainsLive,
  RunFeedLive,
  RunImportsLive,
  RunLinksLive,
  AsksLive,
  RunUndoLive
).pipe(
  Layer.provideMerge(
    Layer.mergeAll(
      HarnessKeysLive,
      RunStoreLive.pipe(
        Layer.provideMerge(RunWakeLive),
        Layer.provide(RunSettledServerLive)
      )
    )
  ),
  Layer.provideMerge(HarnessesLive)
);

export const withRunControl = <A, E, R>(features: Layer.Layer<A, E, R>) =>
  RunControlLive.pipe(
    Layer.provideMerge(RunSlackLive),
    Layer.provideMerge(features)
  );
