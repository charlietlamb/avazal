import { AssistantHomeNoop } from "@avazal/ambient/services/assistant/assistant-home";
import { MembershipLive } from "@avazal/auth/membership/membership";
import { SlackSurfaces } from "@avazal/chat/ports/slack-surfaces";
import { SlackActorsLive } from "@avazal/chat/repositories/accounts/slack-actors";
import { makeWorkspaceBotCredentials } from "@avazal/chat-sync/services/connections/bot-token";
import { makeSlackSurfaces } from "@avazal/slack/provider/writes/slack-surfaces";
import { Effect, Layer } from "effect";
import { AssistantCallQueueLive } from "../assistant/assistant-call-queue";
import {
  AssistantIntentsLive,
  AssistantPicksNone,
} from "../assistant/assistant-intents";
import { AssistantCallsNoop } from "../assistant/run-assistant-call";
import { SlackInteractionsLive } from "../assistant/slack-interactions";
import { WorkspaceFeaturesLive } from "../workspace-features/workspace-features";

const SlackSurfacesLive = Layer.effect(
  SlackSurfaces,
  Effect.flatMap(makeWorkspaceBotCredentials, makeSlackSurfaces)
);

export const SlackInteractionsRouteLive = SlackInteractionsLive.pipe(
  Layer.provide(
    AssistantIntentsLive.pipe(
      Layer.provide(Layer.mergeAll(AssistantCallQueueLive, AssistantPicksNone))
    )
  ),
  Layer.provide(
    Layer.mergeAll(SlackActorsLive, WorkspaceFeaturesLive, MembershipLive)
  ),
  Layer.provideMerge(SlackSurfacesLive)
);

export const BrainL2Live = Layer.mergeAll(
  SlackSurfacesLive,
  AssistantHomeNoop,
  AssistantCallsNoop
);
