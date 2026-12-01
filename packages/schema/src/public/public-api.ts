import { HttpApi, OpenApi } from "@effect/platform";
import { API_KEY_HEADER, withAgentSecurity } from "./agent-authentication";
import { PublicAmbientApi } from "./ambient";
import { PublicAsksApi } from "./asks";
import { PublicAssistantApi } from "./assistant";
import { PublicAttachmentsApi } from "./attachments";
import { PublicCalendarsApi, PublicEventsApi } from "./calendar";
import { PublicChannelsApi } from "./channels";
import { PublicConversationsApi, PublicWorkspacesApi } from "./chat";
import { PublicContactsApi } from "./contacts";
import { DOCS_URL } from "./docs";
import { PublicDocumentsApi } from "./documents";
import { withoutEffectDefaults } from "./effect-defaults";
import { API_KEY_EXAMPLE, API_PATH, MCP_PATH } from "./endpoints";
import {
  PublicBookmarksApi,
  PublicFilesApi,
  PublicHuddlesApi,
  PublicPinsApi,
} from "./files";
import { PublicInboxApi } from "./inbox";
import { PublicLinearApi } from "./linear";
import { PublicListItemsApi } from "./list-items";
import { PublicDraftsApi, PublicThreadsApi } from "./mail";
import { PublicDraftingApi, PublicMailboxesApi } from "./mail-settings";
import { PublicMeApi } from "./me";
import { PublicMessageActionsApi } from "./message-actions";
import { PublicMessageListsApi } from "./message-lists";
import { PublicMessagesApi } from "./messages";
import { PublicOutboxApi } from "./outbox";
import {
  PublicPeopleApi,
  PublicProfileApi,
  PublicUsergroupsApi,
} from "./people";
import { PublicRunsApi } from "./runs";
import { PublicActivityApi, PublicLaterApi } from "./saved";
import { PublicAvailabilityApi, PublicMeetingsApi } from "./scheduling";
import { PublicRefsApi, PublicSearchApi } from "./search";
import { PublicSharesApi } from "./shares";
import { PublicCanvasesApi, PublicListsApi } from "./surfaces";
import { PublicTodosApi } from "./todos";
import { PublicTriggersApi } from "./triggers";
import { PublicWorkApi } from "./work";

export const PUBLIC_API_DESCRIPTION = `Every operation is \`POST ${API_PATH}/<resource>.<action>\` with a JSON body, so agents and scripts call Avazal the same way.

Authenticate with an API key from Settings → API keys, sent as \`${API_KEY_HEADER}: ${API_KEY_EXAMPLE}\` or \`Authorization: Bearer ${API_KEY_EXAMPLE}\`. A key acts as the member who created it, in one organization, and only with the scopes it was given.

The MCP server at \`${MCP_PATH}\` exposes the same operations as tools.

Guides, scopes and MCP setup are at ${DOCS_URL}.`;

export class PublicApi extends HttpApi.make("avazal")
  .add(PublicMeApi)
  .add(PublicInboxApi)
  .add(PublicSearchApi)
  .add(PublicRefsApi)
  .add(PublicThreadsApi)
  .add(PublicDraftsApi)
  .add(PublicOutboxApi)
  .add(PublicAttachmentsApi)
  .add(PublicMailboxesApi)
  .add(PublicDraftingApi)
  .add(PublicWorkspacesApi)
  .add(PublicConversationsApi)
  .add(PublicChannelsApi)
  .add(PublicMessagesApi)
  .add(PublicMessageActionsApi)
  .add(PublicMessageListsApi)
  .add(PublicLaterApi)
  .add(PublicActivityApi)
  .add(PublicFilesApi)
  .add(PublicPinsApi)
  .add(PublicBookmarksApi)
  .add(PublicHuddlesApi)
  .add(PublicPeopleApi)
  .add(PublicUsergroupsApi)
  .add(PublicProfileApi)
  .add(PublicListsApi)
  .add(PublicListItemsApi)
  .add(PublicTodosApi)
  .add(PublicCanvasesApi)
  .add(PublicEventsApi)
  .add(PublicCalendarsApi)
  .add(PublicAvailabilityApi)
  .add(PublicMeetingsApi)
  .add(PublicContactsApi)
  .add(PublicDocumentsApi)
  .add(PublicWorkApi)
  .add(PublicLinearApi)
  .add(PublicSharesApi)
  .add(PublicRunsApi)
  .add(PublicAsksApi)
  .add(PublicAmbientApi)
  .add(PublicAssistantApi)
  .add(PublicTriggersApi)
  .annotate(OpenApi.Title, "Avazal API")
  .annotate(OpenApi.Version, "1")
  .annotate(OpenApi.Description, PUBLIC_API_DESCRIPTION)
  .annotate(OpenApi.Transform, (spec) =>
    withAgentSecurity(withoutEffectDefaults(spec))
  ) {}
