import { HttpApi } from "@effect/platform";
import { AnyMember } from "../access/org-permissions";
import { AgentKeysApi } from "../agents/agent-keys";
import { AgentIdentitiesApi, AgentPicturesApi } from "../agents/identity-api";
import { AgentCredentialsApi } from "../agents/runs/credentials-api";
import { AgentDecisionsApi } from "../agents/runs/decisions-api";
import { AgentRunsApi } from "../agents/runs/runs-api";
import { AmbientApi } from "../ambient/api";
import { TriggersApi } from "../ambient/triggers/api";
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
import { GithubWorkApi, WorkApi } from "../tasks/work-api";
import { WorkDevelopmentApi } from "../tasks/work-development";
import { WorkDocumentsApi } from "../tasks/work-documents";
import { WorkspaceFeaturesApi } from "../workspace-features";

export class AvazalApi extends HttpApi.make("avazal")
  .add(DocumentsApi.annotate(AnyMember, true))
  .add(InboxApi.annotate(AnyMember, true))
  .add(DraftsApi.annotate(AnyMember, true))
  .add(ComposeApi.annotate(AnyMember, true))
  .add(OutboxApi.annotate(AnyMember, true))
  .add(AttachmentsApi.annotate(AnyMember, true))
  .add(ImagesApi.annotate(AnyMember, true))
  .add(LinkTitlesApi.annotate(AnyMember, true))
  .add(MailEventsApi.annotate(AnyMember, true))
  .add(MailSettingsApi.annotate(AnyMember, true))
  .add(OrganizationApi.annotate(AnyMember, true))
  .add(AgentKeysApi.annotate(AnyMember, true))
  .add(AgentIdentitiesApi.annotate(AnyMember, true))
  .add(AgentPicturesApi.annotate(AnyMember, true))
  .add(AgentCredentialsApi.annotate(AnyMember, true))
  .add(AgentRunsApi.annotate(AnyMember, true))
  .add(AgentDecisionsApi.annotate(AnyMember, true))
  .add(TriggersApi.annotate(AnyMember, true))
  .add(AmbientApi.annotate(AnyMember, true))
  .add(BillingApi.annotate(AnyMember, true))
  .add(ChangeRequestsApi.annotate(AnyMember, true))
  .add(WorkspaceFeaturesApi.annotate(AnyMember, true))
  .add(SchedulingApi.annotate(AnyMember, true))
  .add(ContactsApi.annotate(AnyMember, true))
  .add(CalendarApi.annotate(AnyMember, true))
  .add(RefsApi.annotate(AnyMember, true))
  .add(ChatWorkspacesApi.annotate(AnyMember, true))
  .add(ChatReadApi.annotate(AnyMember, true))
  .add(ChatPeopleApi.annotate(AnyMember, true))
  .add(ChatChannelsApi.annotate(AnyMember, true))
  .add(ChatSearchApi.annotate(AnyMember, true))
  .add(ChatSavedApi.annotate(AnyMember, true))
  .add(ChatSurfacesApi.annotate(AnyMember, true))
  .add(WorkApi.annotate(AnyMember, true))
  .add(WorkDevelopmentApi.annotate(AnyMember, true))
  .add(WorkDocumentsApi.annotate(AnyMember, true))
  .add(GithubWorkApi.annotate(AnyMember, true))
  .add(ChatEventsApi.annotate(AnyMember, true))
  .add(NoticesApi.annotate(AnyMember, true))
  .add(ChatWriteApi.annotate(AnyMember, true))
  .add(RealtimeApi.annotate(AnyMember, true))
  .add(ChatWebhooksApi.annotate(AnyMember, true))
  .add(GithubWebhooksApi.annotate(AnyMember, true))
  .add(LinearConnectionApi.annotate(AnyMember, true))
  .add(LinearApi.annotate(AnyMember, true))
  .add(LinearTasksApi.annotate(AnyMember, true))
  .add(LinearWebhooksApi.annotate(AnyMember, true))
  .add(WebhooksApi.annotate(AnyMember, true)) {}
