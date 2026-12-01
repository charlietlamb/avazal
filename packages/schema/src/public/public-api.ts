import { HttpApi, OpenApi } from "@effect/platform";
import { withAgentSecurity } from "./agent-authentication";
import { PublicAmbientApi } from "./ambient";
import { PublicAsksApi } from "./asks";
import { PublicAssistantApi } from "./assistant";
import { PublicAttachmentsApi } from "./attachments";
import { PublicCalendarsApi, PublicEventsApi } from "./calendar";
import { PublicConversationsApi, PublicWorkspacesApi } from "./chat";
import { PublicContactsApi } from "./contacts";
import { PublicDocumentsApi } from "./documents";
import { PublicInboxApi } from "./inbox";
import { PublicLinearApi } from "./linear";
import { PublicDraftsApi, PublicThreadsApi } from "./mail";
import { PublicDraftingApi, PublicMailboxesApi } from "./mail-settings";
import { PublicMeApi } from "./me";
import { PublicMessagesApi } from "./messages";
import { PublicOutboxApi } from "./outbox";
import { PublicRunsApi } from "./runs";
import { PublicAvailabilityApi, PublicMeetingsApi } from "./scheduling";
import { PublicRefsApi, PublicSearchApi } from "./search";
import { PublicSharesApi } from "./shares";
import { PublicCanvasesApi, PublicListsApi, PublicTodosApi } from "./surfaces";
import { PublicTriggersApi } from "./triggers";
import { PublicWorkApi } from "./work";

export const PUBLIC_API_DESCRIPTION = `Every operation is \`POST /v1/<resource>.<action>\` with a JSON body, so agents and scripts call Avazal the same way.

Authenticate with an API key from Settings → API keys, sent as \`x-api-key: avz_…\` or \`Authorization: Bearer avz_…\`. A key acts as the member who created it, in one organization, and only with the scopes it was given.

The MCP server at \`/mcp\` exposes the same operations as tools.`;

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
  .add(PublicMessagesApi)
  .add(PublicListsApi)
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
  .annotate(OpenApi.Transform, withAgentSecurity) {}
