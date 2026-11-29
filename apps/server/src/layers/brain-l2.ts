import { SlackSurfaces } from "@avazal/chat/ports/slack-surfaces";
import { makeWorkspaceBotCredentials } from "@avazal/chat-sync/services/connections/bot-token";
import { makeSlackSurfaces } from "@avazal/slack/provider/writes/slack-surfaces";
import { Effect, Layer } from "effect";

const SlackSurfacesLive = Layer.effect(
  SlackSurfaces,
  Effect.flatMap(makeWorkspaceBotCredentials, makeSlackSurfaces)
);

export const BrainL2Live = SlackSurfacesLive;
