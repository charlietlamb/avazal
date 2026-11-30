import { makeWorkspaceBotCredentials } from "@avazal/chat-sync/services/connections/bot-token";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { BotTarget } from "@avazal/schema/slack/messages";
import { makeBotDms } from "@avazal/slack/provider/writes/slack-surfaces";
import { Cache, Context, Data, Duration, Effect, Exit, Layer } from "effect";

const DM_TTL = Duration.hours(6);

export class BotDms extends Context.Tag("@avazal/server/BotDms")<
  BotDms,
  {
    readonly isBotDm: (
      to: BotTarget,
      channel: ExternalId
    ) => Effect.Effect<boolean>;
  }
>() {}

export const BotDmsLive = Layer.effect(
  BotDms,
  Effect.gen(function* () {
    const open = yield* Effect.flatMap(makeWorkspaceBotCredentials, makeBotDms);
    const channels = yield* Cache.makeWith({
      capacity: 10_000,
      lookup: (to: BotTarget) => open(to),
      timeToLive: (exit) => (Exit.isSuccess(exit) ? DM_TTL : Duration.zero),
    });

    return BotDms.of({
      isBotDm: ({ workspaceId, userExternalId }, channel) =>
        channels.get(Data.struct({ workspaceId, userExternalId })).pipe(
          Effect.map((dm) => dm === channel),
          Effect.catchAll((error) =>
            Effect.as(
              Effect.logWarning("bot dm not opened").pipe(
                Effect.annotateLogs({ reason: error._tag })
              ),
              false
            )
          ),
          Effect.withSpan("BotDms.isBotDm")
        ),
    });
  })
);
