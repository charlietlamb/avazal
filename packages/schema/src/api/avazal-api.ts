import { HttpApi } from "@effect/platform";
import { AccessApi } from "../access/api";
import { ResourceAccessRequestsApi } from "../access/resource-requests";
import { AssistantApi } from "../assistant/api";
import { SharedApi, SharedListsApi } from "../shared/api";
import { StaffApi } from "../staff/metrics";
import { AgentAppsApi } from "./agents/apps";
import { AgentArtifactsApi } from "./agents/artifacts";
import { AgentConnectionsApi } from "./agents/connections";
import { AgentDecisionsApi } from "./agents/decisions";
import { AgentDevicesApi } from "./agents/devices";
import { AgentIdentitiesApi, AgentPicturesApi } from "./agents/identities";
import { AgentKeysApi } from "./agents/keys";
import { AgentRunsApi } from "./agents/runs";
import { AmbientApi } from "./ambient/ambient";
import { TriggersApi } from "./ambient/triggers";
import { BillingApi } from "./billing";
import { CalendarApi } from "./calendar/calendar";
import { SchedulingApi } from "./calendar/scheduling";
import { ChangeRequestsApi } from "./change-requests";
import { ChatChannelsApi } from "./chat/channels";
import { ChatEventsApi } from "./chat/events";
import { ChatListFieldsApi } from "./chat/list-fields";
import { NoticesApi } from "./chat/notices";
import { ChatPeopleApi } from "./chat/people";
import { ChatReadApi } from "./chat/read";
import { RealtimeApi } from "./chat/realtime";
import { ChatSearchApi } from "./chat/search";
import { ChatSlackColumnChecksApi } from "./chat/slack-column-checks";
import { ChatSavedApi, ChatSurfacesApi } from "./chat/surfaces";
import { ChatWebhooksApi, GithubWebhooksApi } from "./chat/webhooks";
import { ChatWorkspacesApi } from "./chat/workspaces";
import { ChatWriteApi } from "./chat/write";
import { ContactsApi } from "./contacts";
import { DocumentsApi } from "./documents";
import {
  LinearApi,
  LinearConnectionApi,
  LinearTasksApi,
  LinearWebhooksApi,
} from "./linear";
import { AttachmentsApi } from "./mail/attachments";
import { ComposeApi } from "./mail/compose";
import { DraftsApi } from "./mail/drafts";
import { MailEventsApi } from "./mail/events";
import { ImagesApi } from "./mail/images";
import { InboxApi } from "./mail/inbox";
import { LinkTitlesApi } from "./mail/link-titles";
import { OutboxApi } from "./mail/outbox";
import { MailSettingsApi } from "./mail/settings";
import { WebhooksApi } from "./mail/webhooks";
import { OpenGraphApi } from "./open-graph";
import { OrganizationApi } from "./organization";
import { RefsApi } from "./refs";
import { WorkDevelopmentApi } from "./tasks/development";
import { WorkDocumentsApi } from "./tasks/documents";
import { GithubWorkApi, WorkApi } from "./tasks/work";
import { SharedViewablesApi, ViewableAccessApi } from "./viewables";
import { WorkspaceFeaturesApi } from "./workspace-features";

export class AvazalApi extends HttpApi.make("avazal")
  .add(DocumentsApi)
  .add(InboxApi)
  .add(DraftsApi)
  .add(ComposeApi)
  .add(OutboxApi)
  .add(AttachmentsApi)
  .add(ImagesApi)
  .add(LinkTitlesApi)
  .add(MailEventsApi)
  .add(MailSettingsApi)
  .add(OrganizationApi)
  .add(AgentKeysApi)
  .add(AgentAppsApi)
  .add(AgentIdentitiesApi)
  .add(AgentPicturesApi)
  .add(AgentConnectionsApi)
  .add(AgentDevicesApi)
  .add(AgentRunsApi)
  .add(AgentArtifactsApi)
  .add(ViewableAccessApi)
  .add(SharedViewablesApi)
  .add(AgentDecisionsApi)
  .add(TriggersApi)
  .add(AmbientApi)
  .add(AssistantApi)
  .add(AccessApi)
  .add(ResourceAccessRequestsApi)
  .add(SharedApi)
  .add(SharedListsApi)
  .add(BillingApi)
  .add(ChangeRequestsApi)
  .add(WorkspaceFeaturesApi)
  .add(StaffApi)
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
  .add(ChatListFieldsApi)
  .add(ChatSlackColumnChecksApi)
  .add(WorkApi)
  .add(WorkDevelopmentApi)
  .add(WorkDocumentsApi)
  .add(GithubWorkApi)
  .add(ChatEventsApi)
  .add(NoticesApi)
  .add(ChatWriteApi)
  .add(RealtimeApi)
  .add(ChatWebhooksApi)
  .add(GithubWebhooksApi)
  .add(LinearConnectionApi)
  .add(LinearApi)
  .add(LinearTasksApi)
  .add(LinearWebhooksApi)
  .add(WebhooksApi)
  .add(OpenGraphApi) {}
