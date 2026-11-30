import { TriggerBacklogStoreLive } from "@avazal/ambient/repositories/trigger-backlog";
import { TriggerBacklogLive } from "@avazal/ambient/services/trigger-backlog";
import { Layer } from "effect";
import { AmbientQueueLive } from "../assistant/ambient-jobs";

export const TriggerBacklogServerLive = TriggerBacklogLive.pipe(
  Layer.provide(AmbientQueueLive),
  Layer.provideMerge(TriggerBacklogStoreLive)
);
