import { HttpApi, OpenApi } from "@effect/platform";
import { PublicAccountsApi } from "./accounts";
import { API_KEY_HEADER, withAgentSecurity } from "./agent-authentication";
import { PublicAsksApi } from "./asks";
import { PublicCommentsApi } from "./comments";
import { PublicConversationsApi } from "./conversations";
import { DOCS_URL } from "./docs";
import { PublicDocumentsApi } from "./documents";
import { withoutEffectDefaults } from "./effect-defaults";
import { PublicEmojiApi } from "./emoji";
import { API_KEY_EXAMPLE, API_PATH, MCP_PATH } from "./endpoints";
import { PublicEventsApi } from "./events";
import { PublicFilesApi } from "./files";
import { PublicInboxApi } from "./inbox";
import { PublicLinksApi } from "./links";
import { PublicListsApi } from "./lists";
import { PublicMeApi } from "./me";
import { PublicMessagesApi } from "./messages";
import { PublicNotificationsApi } from "./notifications";
import { withPublicErrorCodes } from "./openapi-errors";
import { PublicPeopleApi } from "./people";
import { PublicReactionsApi } from "./reactions";
import { PublicRunsApi } from "./runs";
import { PublicSearchApi } from "./search";
import { PublicSettingsApi } from "./settings";
import { PublicSharesApi } from "./shares";
import { PublicTasksApi } from "./tasks";
import { PublicTriggersApi } from "./triggers";

export const PUBLIC_API_DESCRIPTION = `Operations use \`POST ${API_PATH}/<concept>.<verb>\` with a JSON body, so agents and scripts call Avazal the same way. The REST run status URL uses GET. Slack, email, Linear, GitHub and calendars are sources behind Avazal's concepts: a task is a task whether it lives in a Slack List or Linear.

Authenticate with an API key from Settings → API keys, sent as \`${API_KEY_HEADER}: ${API_KEY_EXAMPLE}\` or \`Authorization: Bearer ${API_KEY_EXAMPLE}\`. A key acts as the member who created it, in one organization, and only with the scopes it was given.

The MCP server at \`${MCP_PATH}\` exposes the POST operations as tools.

Tagged JSON errors that include a \`message\` also include a machine-readable \`code\` matching \`_tag\`. Branch on \`code\`, not the human-readable message.

Guides, scopes and MCP setup are at ${DOCS_URL}.`;

export class PublicApi extends HttpApi.make("avazal")
  .add(PublicMeApi)
  .add(PublicAccountsApi)
  .add(PublicSettingsApi)
  .add(PublicSearchApi)
  .add(PublicInboxApi)
  .add(PublicConversationsApi)
  .add(PublicMessagesApi)
  .add(PublicReactionsApi)
  .add(PublicEmojiApi)
  .add(PublicFilesApi)
  .add(PublicPeopleApi)
  .add(PublicListsApi)
  .add(PublicTasksApi)
  .add(PublicCommentsApi)
  .add(PublicLinksApi)
  .add(PublicSharesApi)
  .add(PublicDocumentsApi)
  .add(PublicEventsApi)
  .add(PublicNotificationsApi)
  .add(PublicTriggersApi)
  .add(PublicRunsApi)
  .add(PublicAsksApi)
  .annotate(OpenApi.Title, "Avazal API")
  .annotate(OpenApi.Version, "1")
  .annotate(OpenApi.Description, PUBLIC_API_DESCRIPTION)
  .annotate(OpenApi.Transform, (spec) =>
    withAgentSecurity(
      withoutEffectDefaults({
        ...withPublicErrorCodes(spec as typeof spec & OpenApi.OpenAPISpec),
      })
    )
  ) {}
