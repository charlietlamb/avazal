import { AccessLogLive } from "@avazal/access/access-log";
import { ReceiptStoreLive } from "@avazal/ambient/repositories/receipt-store";
import { DraftNoticeBlocksLive } from "@avazal/ambient/services/assistant/draft-notice-blocks";
import { TrackingLive } from "@avazal/ambient/services/assistant/tracking-live";
import { NoticeDeliveryLive } from "@avazal/ambient/services/notices/deliver-notice";
import { NoticeViewsLive } from "@avazal/ambient/services/notices/notice-views";
import { MembershipLive } from "@avazal/auth/membership/membership";
import { ChatTrackingLive } from "@avazal/chat/repositories/messages/chat-tracking";
import { Layer } from "effect";
import { ReactionRunsLive } from "../assistant/run-reaction";
import { WorkspaceFeaturesLive } from "../workspace-features/workspace-features";

const TrackingServicesLive = TrackingLive.pipe(Layer.provide(ChatTrackingLive));

export const BrainL0Live = Layer.mergeAll(
  AccessLogLive,
  NoticeDeliveryLive.pipe(
    Layer.provide(
      Layer.mergeAll(ReceiptStoreLive, NoticeViewsLive, DraftNoticeBlocksLive)
    )
  ),
  ReactionRunsLive.pipe(
    Layer.provide(Layer.mergeAll(MembershipLive, WorkspaceFeaturesLive))
  )
).pipe(Layer.provideMerge(TrackingServicesLive));
