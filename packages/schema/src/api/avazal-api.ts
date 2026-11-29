import { HttpApi } from "@effect/platform";
import { AccessApi } from "../access/api";
import { AccessRequestsApi } from "../access/requests";
import { AgentKeysApi } from "../agents/agent-keys";
import { AgentConnectionsApi } from "../agents/connections/connections-api";
import { AgentDevicesApi } from "../agents/devices/devices-api";
import { AgentIdentitiesApi, AgentPicturesApi } from "../agents/identity-api";
import { AgentDecisionsApi } from "../agents/runs/decisions-api";
import { AgentRunsApi } from "../agents/runs/runs-api";
import { AmbientApi } from "../ambient/api";
import { TriggersApi } from "../ambient/triggers/api";
import { AssistantApi } from "../assistant/api";
import { BillingApi } from "../billing";
import { CalendarApi } from "../calendar/api";
import { SchedulingApi } from "../calendar/scheduling";
import { ChangeRequestsApi } from "../change-requests";
import { ChatChannelsApi } from "../chat/api/channels";
import { ChatEventsApi } from "../chat/api/events";
import { ChatPeopleApi } from "../chat/api/people";
import { ChatReadApi } from "../chat/api/read";
import { RealtimeApi } from "../chat/api/realtime";
import { ChatSearchApi } from "../chat/api/search";
import { ChatSavedApi, ChatSurfacesApi } from "../chat/api/surfaces";
import { ChatWebhooksApi, GithubWebhooksApi } from "../chat/api/webhooks";
import { ChatWorkspacesApi } from "../chat/api/workspaces";
import { ChatWriteApi } from "../chat/api/write";
import { NoticesApi } from "../chat/notices/notice";
import { ContactsApi } from "../contacts/api";
import { DocumentsApi } from "../documents/api";
import {
  LinearApi,
  LinearConnectionApi,
  LinearTasksApi,
  LinearWebhooksApi,
} from "../linear/linear-api";
import { AttachmentsApi } from "../mail/api/attachments";
import { ComposeApi } from "../mail/api/compose";
import { DraftsApi } from "../mail/api/drafts";
import { MailEventsApi } from "../mail/api/events";
import { ImagesApi } from "../mail/api/images";
import { InboxApi } from "../mail/api/inbox";
import { LinkTitlesApi } from "../mail/api/link-titles";
import { OutboxApi } from "../mail/api/outbox";
import { WebhooksApi } from "../mail/api/webhooks";
import { MailSettingsApi } from "../mail/settings";
import { OrganizationApi } from "../organization";
import { RefsApi } from "../refs/refs-api";
import { SharedApi, SharedListsApi } from "../shared/api";
import { GithubWorkApi, WorkApi } from "../tasks/work-api";
import { WorkDevelopmentApi } from "../tasks/work-development";
import { WorkDocumentsApi } from "../tasks/work-documents";
import { WorkspaceFeaturesApi } from "../workspace-features";
import { OpenGraphApi } from "./open-graph";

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
  .add(AgentIdentitiesApi)
  .add(AgentPicturesApi)
  .add(AgentConnectionsApi)
  .add(AgentDevicesApi)
  .add(AgentRunsApi)
  .add(AgentDecisionsApi)
  .add(TriggersApi)
  .add(AmbientApi)
  .add(AssistantApi)
  .add(AccessRequestsApi)
  .add(AccessApi)
  .add(SharedApi)
  .add(SharedListsApi)
  .add(BillingApi)
  .add(ChangeRequestsApi)
  .add(WorkspaceFeaturesApi)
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
