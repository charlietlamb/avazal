import { AccessLogLive } from "@avazal/access/access-log";
import { TrackingReplyLive } from "@avazal/ai/services/tracking/tracking-reply";
import { LabelStoreLive } from "@avazal/ambient/repositories/label-store";
import { LinkStoreLive } from "@avazal/ambient/repositories/link-store";
import { PastMatchStoreLive } from "@avazal/ambient/repositories/past-match-store";
import { ReceiptStoreLive } from "@avazal/ambient/repositories/receipt-store";
import { TriggerRostersLive } from "@avazal/ambient/repositories/trigger-rosters";
import { TriggerStoreLive } from "@avazal/ambient/repositories/trigger-store";
import { VerdictFactsLive } from "@avazal/ambient/repositories/verdict-facts";
import { AmbientEffectsLive } from "@avazal/ambient/services/ambient-effects";
import { AmbientStateLive } from "@avazal/ambient/services/ambient-state";
import { AssistantHomeLive } from "@avazal/ambient/services/assistant/assistant-home";
import { DraftNoticeBlocksLive } from "@avazal/ambient/services/assistant/draft-notice-blocks";
import { DraftSendLive } from "@avazal/ambient/services/assistant/draft-send";
import { LabelArrivalsLive } from "@avazal/ambient/services/assistant/label-arrivals";
import { OwedLive } from "@avazal/ambient/services/assistant/owed";
import { ShipmentsLive } from "@avazal/ambient/services/assistant/shipments";
import { TrackingLive } from "@avazal/ambient/services/assistant/tracking-live";
import { WelcomeNoticeBlocksLive } from "@avazal/ambient/services/assistant/welcome-notice-blocks";
import { BrainLinksLive } from "@avazal/ambient/services/brain-links";
import {
  TriggerMatchesLive,
  TriggerTryStored,
} from "@avazal/ambient/services/dispatch/trigger-dispatch";
import { TriggerRoutesLive } from "@avazal/ambient/services/dispatch/trigger-routes";
import { NoticeDeliveryLive } from "@avazal/ambient/services/notices/deliver-notice";
import { firstNoticeBlocks } from "@avazal/ambient/services/notices/notice-blocks";
import { NoticeViewsLive } from "@avazal/ambient/services/notices/notice-views";
import { PastMatchesLive } from "@avazal/ambient/services/past-matches";
import { TriggerTickerLive } from "@avazal/ambient/services/trigger-ticker";
import { TriggersLive } from "@avazal/ambient/services/triggers";
import { MembershipLive } from "@avazal/auth/membership/membership";
import { SlackActorsLive } from "@avazal/chat/repositories/accounts/slack-actors";
import { RostersLive } from "@avazal/chat/repositories/members/rosters";
import { ChatDraftsLive } from "@avazal/chat/repositories/messages/chat-drafts";
import { ChatTrackingLive } from "@avazal/chat/repositories/messages/chat-tracking";
import { Layer } from "effect";
import { AccessGrantsLive } from "../access-live";
import { IssueTeamsLive } from "../ambient/issue-teams";
import { RunEffectsLive } from "../ambient/run-effects";
import { AmbientQueueLive } from "../assistant/ambient-jobs";
import { BotDmsLive } from "../assistant/bot-dms";
import { DmDescribeLive } from "../assistant/dm-describe";
import { LinkUnfurlsLive } from "../assistant/link-unfurls";
import { ReactionRunsLive } from "../assistant/run-reaction";
import { TrackingFactsLive } from "../assistant/tracking-facts";
import { RunGateLive } from "../public/run-gate";
import { RunToolsLive } from "../public/run-tools";
import { WorkspaceFeaturesLive } from "../workspace-features/workspace-features";
import { AmbientNoticesServerLive } from "./ambient-notices";
import { SlackSurfacesLive } from "./chat-engine";
import { TriggerBacklogServerLive } from "./trigger-backlog";

export const AmbientLive = Layer.mergeAll(
  AmbientQueueLive,
  TriggersLive,
  PastMatchesLive.pipe(Layer.provide(PastMatchStoreLive)),
  TriggerBacklogServerLive
).pipe(
  Layer.provideMerge(AmbientNoticesServerLive),
  Layer.provideMerge(TriggerStoreLive)
);

export const withTriggerDispatch = <A, E, R>(features: Layer.Layer<A, E, R>) =>
  TriggerMatchesLive.pipe(
    Layer.provide(AmbientNoticesServerLive),
    Layer.provideMerge(features)
  );

export const withTriggerTry = <A, E, R>(features: Layer.Layer<A, E, R>) =>
  TriggerTryStored.pipe(
    Layer.provide(AmbientNoticesServerLive),
    Layer.provideMerge(features)
  );

const BrainLive = Layer.mergeAll(OwedLive, LabelArrivalsLive).pipe(
  Layer.provideMerge(Layer.mergeAll(AmbientStateLive, AmbientEffectsLive)),
  Layer.provideMerge(AmbientNoticesServerLive),
  Layer.provideMerge(BrainLinksLive),
  Layer.provideMerge(
    Layer.mergeAll(
      LabelStoreLive,
      LinkStoreLive,
      ReceiptStoreLive,
      VerdictFactsLive,
      IssueTeamsLive
    )
  )
);

export const withBrain = <A, E, R>(features: Layer.Layer<A, E, R>) =>
  RunGateLive.pipe(
    Layer.provideMerge(RunToolsLive),
    Layer.provideMerge(RunEffectsLive),
    Layer.provideMerge(BrainLive),
    Layer.provideMerge(features)
  );

const TrackingServicesLive = TrackingLive.pipe(Layer.provide(ChatTrackingLive));

const AssistantNoticesLive = Layer.mergeAll(
  AccessLogLive,
  NoticeDeliveryLive.pipe(
    Layer.provide(
      Layer.mergeAll(
        ReceiptStoreLive,
        NoticeViewsLive,
        firstNoticeBlocks([DraftNoticeBlocksLive, WelcomeNoticeBlocksLive])
      )
    )
  ),
  ReactionRunsLive.pipe(
    Layer.provide(Layer.mergeAll(MembershipLive, WorkspaceFeaturesLive))
  )
).pipe(Layer.provideMerge(TrackingServicesLive));

const AssistantSurfacesLive = Layer.mergeAll(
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

const AssistantShippingLive = Layer.mergeAll(
  DraftSendLive.pipe(Layer.provide(ReceiptStoreLive)),
  ShipmentsLive.pipe(
    Layer.provide(TrackingReplyLive.pipe(Layer.provide(TrackingFactsLive))),
    Layer.provide(AmbientNoticesServerLive)
  )
);

const TriggerRoutesServerLive = TriggerRoutesLive.pipe(
  Layer.provide(Layer.mergeAll(ChatDraftsLive, TriggerRostersLive))
);

export const withAssistant = <A, E, R>(domain: Layer.Layer<A, E, R>) =>
  Layer.mergeAll(
    AccessGrantsLive,
    AssistantShippingLive,
    TriggerTickerLive,
    TriggerRoutesServerLive
  ).pipe(
    Layer.provideMerge(AssistantNoticesLive),
    Layer.provideMerge(AssistantSurfacesLive),
    Layer.provideMerge(domain)
  );
