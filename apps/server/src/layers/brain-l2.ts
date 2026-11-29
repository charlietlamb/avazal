import { AssistantHomeNoop } from "@avazal/ambient/services/assistant/assistant-home";
import { SlackSurfaces } from "@avazal/chat/ports/slack-surfaces";
import { makeWorkspaceBotCredentials } from "@avazal/chat-sync/services/connections/bot-token";
import { makeSlackSurfaces } from "@avazal/slack/provider/writes/slack-surfaces";
import { Effect, Layer } from "effect";
import { AssistantCallsNoop } from "../assistant/run-assistant-call";

const SlackSurfacesLive = Layer.effect(
  SlackSurfaces,
  Effect.flatMap(makeWorkspaceBotCredentials, makeSlackSurfaces)
);

export const BrainL2Live = Layer.mergeAll(
  SlackSurfacesLive,
  AssistantHomeNoop,
  AssistantCallsNoop
);
