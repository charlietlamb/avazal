import { ArtifactContentLive } from "@avazal/agents/repositories/artifact-content";
import { ArtifactRowsLive } from "@avazal/agents/repositories/artifact-rows";
import { ConnectionsLive } from "@avazal/agents/repositories/connections";
import { RunStoreLive } from "@avazal/agents/repositories/run-store";
import { ArtifactsLive } from "@avazal/agents/services/artifacts";
import { AsksLive } from "@avazal/agents/services/asks";
import { DeviceRunsLive } from "@avazal/agents/services/device-runs";
import { HarnessesLive } from "@avazal/agents/services/harnesses";
import { RunCaptainsLive } from "@avazal/agents/services/run-captains";
import { RunControlLive } from "@avazal/agents/services/run-control";
import { RunFeedLive } from "@avazal/agents/services/run-feed";
import { RunImportsLive } from "@avazal/agents/services/run-imports";
import { RunLinksLive } from "@avazal/agents/services/run-links";
import { RunUndoLive } from "@avazal/agents/services/run-undo";
import { RunWakeLive } from "@avazal/triggers/runs/run-wake";
import { Layer } from "effect";
import { GithubRepoAccessLive } from "../agents/github-repo-access";
import { IdentityRouterLive } from "../agents/identity-router";
import { RunApprovalAccessLive } from "../agents/run-approval-access";
import { RunSettledLive, SettledObserversLive } from "../agents/run-settled";
import { RunSlackLive } from "../agents/run-slack";
import { AmbientQueueLive } from "../assistant/ambient-jobs";
import { TodoRunContextLive } from "../routes/chat/todo-run-context";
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
  RunUndoLive,
  ArtifactsLive.pipe(
    Layer.provide(Layer.merge(ArtifactContentLive, ArtifactRowsLive))
  )
).pipe(
  Layer.provideMerge(
    Layer.mergeAll(
      ConnectionsLive,
      RunStoreLive.pipe(
        Layer.provideMerge(RunWakeLive),
        Layer.provide(RunSettledServerLive)
      )
    )
  ),
  Layer.provideMerge(HarnessesLive),
  Layer.provideMerge(GithubRepoAccessLive)
);

export const withRunControl = <A, E, R>(features: Layer.Layer<A, E, R>) =>
  IdentityRouterLive.pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        RunControlLive.pipe(
          Layer.provide(Layer.merge(TodoRunContextLive, RunApprovalAccessLive))
        ),
        DeviceRunsLive
      )
    ),
    Layer.provideMerge(RunSlackLive),
    Layer.provideMerge(features)
  );
