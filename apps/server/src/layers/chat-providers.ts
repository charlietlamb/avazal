import {
  ChatProviders,
  makeChatProviders,
} from "@avazal/chat/ports/chat-provider";
import { RateBudgetsLive } from "@avazal/chat/repositories/rate-budgets";
import { makeSlackProvider } from "@avazal/slack/provider/slack-provider";
import { SlackWireLive } from "@avazal/slack/transport/wire";
import { Effect, Layer } from "effect";
import { makeChatSandboxProvider } from "../dev/chat-sandbox-provider";
import { DevSandbox } from "../dev/dev-sandbox";

export const ChatProvidersLive = Layer.effect(
  ChatProviders,
  Effect.gen(function* () {
    const slack = yield* makeSlackProvider;
    if (!(yield* DevSandbox).enabled) {
      return makeChatProviders([slack]);
    }
    return makeChatProviders([slack, yield* makeChatSandboxProvider]);
  })
).pipe(Layer.provideMerge(SlackWireLive), Layer.provideMerge(RateBudgetsLive));
