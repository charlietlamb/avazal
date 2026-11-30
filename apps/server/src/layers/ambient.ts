import { LabelStoreLive } from "@avazal/ambient/repositories/label-store";
import { LinkStoreLive } from "@avazal/ambient/repositories/link-store";
import { PastMatchStoreLive } from "@avazal/ambient/repositories/past-match-store";
import { ReceiptStoreLive } from "@avazal/ambient/repositories/receipt-store";
import { TriggerStoreLive } from "@avazal/ambient/repositories/trigger-store";
import { VerdictFactsLive } from "@avazal/ambient/repositories/verdict-facts";
import { AmbientEffectsLive } from "@avazal/ambient/services/ambient-effects";
import { AmbientStateLive } from "@avazal/ambient/services/ambient-state";
import { LabelArrivalsLive } from "@avazal/ambient/services/assistant/label-arrivals";
import { OwedLive } from "@avazal/ambient/services/assistant/owed";
import { BrainLinksLive } from "@avazal/ambient/services/brain-links";
import {
  TriggerMatchesLive,
  TriggerTryStored,
} from "@avazal/ambient/services/dispatch/trigger-dispatch";
import { PastMatchesLive } from "@avazal/ambient/services/past-matches";
import { TriggersLive } from "@avazal/ambient/services/triggers";
import { Layer } from "effect";
import { IssueTeamsLive } from "../ambient/issue-teams";
import { RunEffectsLive } from "../ambient/run-effects";
import { AmbientQueueLive } from "../assistant/ambient-jobs";
import { RunGateLive } from "../public/run-gate";
import { RunToolsLive } from "../public/run-tools";
import { AmbientNoticesServerLive } from "./ambient-notices";
import { TriggerBacklogServerLive } from "./trigger-backlog";

export const AmbientLive = Layer.mergeAll(
  AmbientQueueLive,
  TriggersLive,
  PastMatchesLive.pipe(Layer.provide(PastMatchStoreLive)),
  TriggerBacklogServerLive
).pipe(
  Layer.provideMerge(AmbientNoticesServerLive),
  Layer.provideMerge(TriggerStoreLive)
);

export const withTriggerDispatch = <A, E, R>(features: Layer.Layer<A, E, R>) =>
  TriggerMatchesLive.pipe(
    Layer.provide(AmbientNoticesServerLive),
    Layer.provideMerge(features)
  );

export const withTriggerTry = <A, E, R>(features: Layer.Layer<A, E, R>) =>
  TriggerTryStored.pipe(
    Layer.provide(AmbientNoticesServerLive),
    Layer.provideMerge(features)
  );

const BrainLive = Layer.mergeAll(OwedLive, LabelArrivalsLive).pipe(
  Layer.provideMerge(Layer.mergeAll(AmbientStateLive, AmbientEffectsLive)),
  Layer.provideMerge(AmbientNoticesServerLive),
  Layer.provideMerge(BrainLinksLive),
  Layer.provideMerge(
    Layer.mergeAll(
      LabelStoreLive,
      LinkStoreLive,
      ReceiptStoreLive,
      VerdictFactsLive,
      IssueTeamsLive
    )
  )
);

export const withBrain = <A, E, R>(features: Layer.Layer<A, E, R>) =>
  RunGateLive.pipe(
    Layer.provideMerge(RunToolsLive),
    Layer.provideMerge(RunEffectsLive),
    Layer.provideMerge(BrainLive),
    Layer.provideMerge(features)
  );
