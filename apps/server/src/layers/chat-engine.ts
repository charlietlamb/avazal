import { MessageArrivalsLive } from "@avazal/ai/services/ambient/message-arrivals";
import { ChatPreferencesStoreLive } from "@avazal/chat/repositories/chat-preferences";
import { ChatSyncLive } from "@avazal/chat-sync/services/chat-sync";
import { ChatIngest } from "@avazal/chat-sync/services/ingest/ingest";
import { SlackConfig } from "@avazal/slack/config";
import { runSocketMode } from "@avazal/slack/transport/socket-mode";
import { SLACK_PROVIDER_ID } from "@avazal/slack/transport/wire";
import { Effect, Layer, Option } from "effect";
import { SlackLinksLive } from "@/agents/slack-links";
import { ReactionGateLive } from "@/assistant/reaction-gate";
import { IngestAnnouncementsLive } from "@/chat/ingest-announcements";
import {
  SlackInteractions,
  socketRequest,
} from "../assistant/slack-interactions";
import { AppEventsRouteLive, SlackInteractionsRouteLive } from "./brain-l2";

const SocketModeLive = Layer.scopedDiscard(
  Effect.gen(function* () {
    const config = yield* SlackConfig;
    if (!config.socketMode) {
      return;
    }
    const ingest = yield* ChatIngest;
    const interactions = yield* SlackInteractions;
    yield* Effect.forkScoped(
      runSocketMode(
        (payload) =>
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
            ),
        (payload) =>
          interactions.receive(socketRequest(payload), { trusted: true }).pipe(
            Effect.map(Option.getOrUndefined),
            Effect.catchAll((error) =>
              Effect.as(
                Effect.logWarning("socket interaction refused").pipe(
                  Effect.annotateLogs({ reason: error._tag })
                ),
                undefined
              )
            )
          )
      )
    );
  })
);

export const ChatEngineLive = SocketModeLive.pipe(
  Layer.provideMerge(SlackInteractionsRouteLive),
  Layer.provideMerge(ChatSyncLive),
  Layer.provide(
    IngestAnnouncementsLive.pipe(
      Layer.provide(
        Layer.mergeAll(
          MessageArrivalsLive,
          SlackLinksLive,
          ReactionGateLive.pipe(Layer.provide(ChatPreferencesStoreLive)),
          AppEventsRouteLive
        )
      )
    )
  )
);
