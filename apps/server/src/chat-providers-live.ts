import { ChatProviders, makeChatProviders } from "@avazal/chat/chat-provider";
import { RateBudgetsLive } from "@avazal/chat/rate-budgets";
import { SlackConfigLive } from "@avazal/slack/config";
import { makeSlackProvider } from "@avazal/slack/slack-provider";
import { SlackWireLive } from "@avazal/slack/wire";
import { Effect, Layer } from "effect";

export const ChatProvidersLive = Layer.effect(
  ChatProviders,
  Effect.map(makeSlackProvider, (slack) => makeChatProviders([slack]))
).pipe(
  Layer.provideMerge(SlackWireLive),
  Layer.provideMerge(Layer.mergeAll(SlackConfigLive, RateBudgetsLive))
);
