import { ReceiptStoreLive } from "@avazal/ambient/repositories/receipt-store";
import { AssistantHomeLive } from "@avazal/ambient/services/assistant/assistant-home";
import { DraftEditsLive } from "@avazal/ambient/services/assistant/draft-edit";
import { MembershipLive } from "@avazal/auth/membership/membership";
import { SlackSurfaces } from "@avazal/chat/ports/slack-surfaces";
import { SlackActorsLive } from "@avazal/chat/repositories/accounts/slack-actors";
import { RostersLive } from "@avazal/chat/repositories/members/rosters";
import { ChatDraftsLive } from "@avazal/chat/repositories/messages/chat-drafts";
import { makeWorkspaceBotCredentials } from "@avazal/chat-sync/services/connections/bot-token";
import { makeSlackSurfaces } from "@avazal/slack/provider/writes/slack-surfaces";
import { Effect, Layer } from "effect";
import { AppEventsGateLive } from "../assistant/app-events";
import { AssistantIntentsLive } from "../assistant/assistant-intents";
import { AssistantPicksLive } from "../assistant/assistant-picks";
import { BotDmsLive } from "../assistant/bot-dms";
import { DmDescribeLive } from "../assistant/dm-describe";
import { LinkUnfurlsLive } from "../assistant/link-unfurls";
import { SlackInteractionsLive } from "../assistant/slack-interactions";
import { WorkspaceFeaturesLive } from "../workspace-features/workspace-features";
import { TrackingServicesLive } from "./brain-l0";

const SlackSurfacesLive = Layer.effect(
  SlackSurfaces,
  Effect.flatMap(makeWorkspaceBotCredentials, makeSlackSurfaces)
);

const SlackMembersLive = Layer.mergeAll(
  SlackActorsLive,
  WorkspaceFeaturesLive,
  MembershipLive
);

export const SlackInteractionsRouteLive = SlackInteractionsLive.pipe(
  Layer.provide(
    AssistantIntentsLive.pipe(
      Layer.provide(AssistantPicksLive),
      Layer.provide(
        DraftEditsLive.pipe(
          Layer.provide(Layer.mergeAll(ReceiptStoreLive, ChatDraftsLive))
        )
      )
    )
  ),
  Layer.provide(SlackMembersLive),
  Layer.provideMerge(SlackSurfacesLive)
);

export const AppEventsRouteLive = AppEventsGateLive.pipe(
  Layer.provide(SlackMembersLive)
);

export const BrainL2Live = Layer.mergeAll(
  SlackSurfacesLive,
  AssistantHomeLive.pipe(
    Layer.provide(Layer.mergeAll(SlackSurfacesLive, TrackingServicesLive))
  ),
  LinkUnfurlsLive.pipe(
    Layer.provide(
      Layer.mergeAll(SlackSurfacesLive, SlackActorsLive, RostersLive)
    )
  ),
  DmDescribeLive.pipe(
    Layer.provide(
      Layer.mergeAll(SlackSurfacesLive, WorkspaceFeaturesLive, BotDmsLive)
    )
  )
);
