import { HttpApi } from "@effect/platform";
import { AttachmentsApi } from "./attachments-api";
import { BillingApi } from "./billing";
import { CalendarApi } from "./calendar-api";
import { ChangeRequestsApi } from "./change-requests";
import { ChatChannelsApi } from "./chat-channels-api";
import { ChatEventsApi } from "./chat-events-api";
import { ChatPeopleApi } from "./chat-people-api";
import { ChatReadApi } from "./chat-read-api";
import { RealtimeApi } from "./chat-realtime-api";
import { ChatSearchApi } from "./chat-search-api";
import { ChatSavedApi, ChatSurfacesApi } from "./chat-surfaces-api";
import { ChatWebhooksApi } from "./chat-webhooks-api";
import { ChatWorkspacesApi } from "./chat-workspaces-api";
import { ChatWriteApi } from "./chat-write-api";
import { ComposeApi } from "./compose-api";
import { ContactsApi } from "./contacts-api";
import { DocumentsApi } from "./documents-api";
import { DraftsApi } from "./drafts-api";
import { ImagesApi } from "./images-api";
import { InboxApi } from "./inbox-api";
import { LabelsApi } from "./labels-api";
import { LinkTitlesApi } from "./link-titles-api";
import { MailEventsApi } from "./mail-events-api";
import { MailSettingsApi } from "./mail-settings";
import { WebhooksApi } from "./mail-webhooks-api";
import { NoticesApi } from "./notice";
import { OrganizationApi } from "./organization";
import { OutboxApi } from "./outbox-api";
import { RefsApi } from "./refs/refs-api";
import { SchedulingApi } from "./scheduling";
import { SendingHealthApi } from "./sending-health";

export class AvazalApi extends HttpApi.make("avazal")
  .add(DocumentsApi)
  .add(InboxApi)
  .add(LabelsApi)
  .add(DraftsApi)
  .add(ComposeApi)
  .add(OutboxApi)
  .add(AttachmentsApi)
  .add(ImagesApi)
  .add(LinkTitlesApi)
  .add(MailEventsApi)
  .add(MailSettingsApi)
  .add(SendingHealthApi)
  .add(OrganizationApi)
  .add(BillingApi)
  .add(ChangeRequestsApi)
  .add(SchedulingApi)
  .add(ContactsApi)
  .add(CalendarApi)
  .add(RefsApi)
  .add(ChatWorkspacesApi)
  .add(ChatReadApi)
  .add(ChatPeopleApi)
  .add(ChatChannelsApi)
  .add(ChatSearchApi)
  .add(ChatSavedApi)
  .add(ChatSurfacesApi)
  .add(ChatEventsApi)
  .add(NoticesApi)
  .add(ChatWriteApi)
  .add(RealtimeApi)
  .add(ChatWebhooksApi)
  .add(WebhooksApi) {}
