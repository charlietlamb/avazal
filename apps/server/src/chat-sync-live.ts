import { ChatSyncLive } from "@avazal/chat-sync/chat-sync";
import { ChatIngest } from "@avazal/chat-sync/ingest";
import { SlackConfig, SlackConfigLive } from "@avazal/slack/config";
import { runSocketMode } from "@avazal/slack/socket-mode";
import { SLACK_PROVIDER_ID } from "@avazal/slack/wire";
import { Effect, Layer } from "effect";

const SocketModeLive = Layer.scopedDiscard(
  Effect.gen(function* () {
    const config = yield* SlackConfig;
    if (!config.socketMode) {
      return;
    }
    const ingest = yield* ChatIngest;
    yield* Effect.forkScoped(
      runSocketMode((payload) =>
        ingest
          .receive(
            SLACK_PROVIDER_ID,
            { headers: {}, rawBody: JSON.stringify(payload) },
            { trusted: true }
          )
          .pipe(
            Effect.catchAll((error) =>
              Effect.logWarning("socket event not ingested").pipe(
                Effect.annotateLogs({ reason: error._tag })
              )
            ),
            Effect.asVoid
          )
      )
    );
  })
).pipe(Layer.provide(SlackConfigLive));

export const ChatEngineLive = SocketModeLive.pipe(
  Layer.provideMerge(ChatSyncLive)
);
