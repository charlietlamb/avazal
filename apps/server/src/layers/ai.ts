import { AiQueueLive } from "@avazal/ai/ai-queue";
import { AiStoreLive } from "@avazal/ai/ai-store";
import { ClassifierLive } from "@avazal/ai/classify";
import { ComposeLive } from "@avazal/ai/compose";
import { ComposeStoreLive } from "@avazal/ai/compose-store";
import { DraftModelLive } from "@avazal/ai/draft-model";
import { DraftReplyLive } from "@avazal/ai/draft-reply";
import { DraftStoreLive } from "@avazal/ai/draft-store";
import { DraftTriggerLive } from "@avazal/ai/draft-trigger";
import { DraftsLive } from "@avazal/ai/drafts";
import { ForwardComposeLive } from "@avazal/ai/forward-compose";
import { InboxLive } from "@avazal/ai/inbox";
import { JevLive } from "@avazal/ai/jev";
import { LabelStoreLive } from "@avazal/ai/label-store";
import { MailSettingsLive } from "@avazal/ai/mail-settings";
import { OutboxSourcesLive } from "@avazal/ai/outbox-sources";
import { ProposalChecksLive } from "@avazal/ai/proposal-checks";
import { ReadyMessagesLive } from "@avazal/ai/ready-messages";
import { ReplySenderLive } from "@avazal/ai/send-reply";
import { SendUndoLive } from "@avazal/ai/send-undo";
import { SmartLabelsLive } from "@avazal/ai/smart-labels";
import { ContactBookLive } from "@avazal/contacts/contact-book";
import { ContactJobsLive } from "@avazal/contacts/contact-jobs";
import { ContactProjectionLive } from "@avazal/contacts/contact-projection";
import { ContactReadyMessages } from "@avazal/contacts/contact-ready-messages";
import { ContactSearchLive } from "@avazal/contacts/contact-search";
import { GooglePeopleLive } from "@avazal/contacts/google-people";
import { PeopleSyncLive } from "@avazal/contacts/people-sync";
import { ForwardAttachmentsLive } from "@avazal/mail/forward-attachments";
import { ImageLinksLive } from "@avazal/mail/image-links";
import { LinkMediaLive } from "@avazal/mail/link-media";
import { OutboxLive } from "@avazal/mail/outbox";
import { OutboxConfigLive } from "@avazal/mail/outbox-config";
import { OutboxQueueLive } from "@avazal/mail/outbox-queue";
import { OutboxRepositoryLive } from "@avazal/mail/outbox-repository";
import { PageTitlesLive } from "@avazal/mail/page-titles";
import { ReceivedAttachmentsLive } from "@avazal/mail/received-attachments";
import { RemoteImagesLive } from "@avazal/mail/remote-images";
import { AttachmentStoreLive } from "@avazal/mail/s3-attachment-store";
import { SendAsLive } from "@avazal/mail/send-as";
import { Layer } from "effect";
import { SchedulingLive } from "./scheduling";

export const AiServicesLive = Layer.mergeAll(
  InboxLive,
  SmartLabelsLive,
  DraftReplyLive,
  ProposalChecksLive,
  DraftsLive,
  ReplySenderLive,
  ComposeLive,
  SendUndoLive,
  MailSettingsLive,
  ContactSearchLive,
  ContactBookLive,
  ReceivedAttachmentsLive,
  ImageLinksLive,
  RemoteImagesLive,
  PageTitlesLive,
  LinkMediaLive,
  ForwardComposeLive.pipe(Layer.provideMerge(ForwardAttachmentsLive))
).pipe(
  Layer.provideMerge(ClassifierLive),
  Layer.provideMerge(DraftTriggerLive),
  Layer.provideMerge(OutboxLive),
  Layer.provideMerge(OutboxSourcesLive),
  Layer.provideMerge(
    Layer.mergeAll(
      OutboxRepositoryLive,
      AiStoreLive,
      LabelStoreLive,
      DraftStoreLive,
      ComposeStoreLive,
      SendAsLive,
      SchedulingLive,
      PeopleSyncLive.pipe(Layer.provide(GooglePeopleLive))
    )
  )
);

const AiAdaptersLive = Layer.mergeAll(
  OutboxQueueLive,
  OutboxConfigLive,
  AttachmentStoreLive,
  DraftModelLive,
  JevLive,
  AiQueueLive,
  ContactJobsLive,
  ContactProjectionLive
);

export const AiLive = ContactReadyMessages.pipe(
  Layer.provide(ReadyMessagesLive),
  Layer.provideMerge(AiServicesLive),
  Layer.provideMerge(AiAdaptersLive)
);
