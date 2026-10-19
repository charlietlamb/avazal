import { AiQueueLive } from "@avazal/ai/ai-queue";
import { AiStoreLive } from "@avazal/ai/ai-store";
import { ClassifierLive } from "@avazal/ai/classify";
import { InboxLive } from "@avazal/ai/inbox";
import { JevLive } from "@avazal/ai/jev";
import { LabelStoreLive } from "@avazal/ai/label-store";
import { ReadyMessagesLive } from "@avazal/ai/ready-messages";
import { SmartLabelsLive } from "@avazal/ai/smart-labels";
import { SecretBoxLive } from "@avazal/auth/secret-box";
import { Layer } from "effect";

export const AiLive = Layer.mergeAll(
  ReadyMessagesLive,
  ClassifierLive,
  InboxLive,
  SmartLabelsLive
).pipe(
  Layer.provideMerge(
    Layer.mergeAll(
      AiStoreLive,
      LabelStoreLive,
      JevLive,
      AiQueueLive,
      SecretBoxLive
    )
  )
);
