import { TriggerRostersLive } from "@avazal/ambient/repositories/trigger-rosters";
import { TriggerRoutesLive } from "@avazal/ambient/services/dispatch/trigger-routes";
import { ChatDraftsLive } from "@avazal/chat/repositories/messages/chat-drafts";
import { Layer } from "effect";

export const BrainL6Live = TriggerRoutesLive.pipe(
  Layer.provide(Layer.mergeAll(ChatDraftsLive, TriggerRostersLive))
);
