import { HttpApi, OpenApi } from "@effect/platform";
import { EntitiesApi } from "./groups/entities-api";
import { EventsApi } from "./groups/events-api";
import { InboxApi } from "./groups/inbox-api";
import { KeysApi } from "./groups/keys-api";
import { LinksApi } from "./groups/links-api";
import {
  AppsApi,
  MembersApi,
  SettingsApi,
  UsageApi,
} from "./groups/organization-api";
import { PeopleApi } from "./groups/people-api";
import { TimelineApi } from "./groups/timeline-api";
import { RunsApi, TriggersApi } from "./groups/triggers-api";
import { WorkApi } from "./groups/work-api";
import { DeliveriesApi, SourcesApi, TargetsApi } from "./sources/sources-api";

export const LEDGER_API_DESCRIPTION =
  "Avazal: every event from your tools, linked into work items, with each link's tier and evidence. Operations are `POST /v1/<resource>.<verb>` with a JSON body. Authenticate with an `avl_` API key as `Authorization: Bearer avl_…`, an OAuth token from the MCP flow, or the Avazal web session. Lists return `{ items, nextCursor }`; errors carry a `hint` that names the fix.";

export class LedgerApi extends HttpApi.make("ledger")
  .add(EventsApi)
  .add(EntitiesApi)
  .add(TimelineApi)
  .add(WorkApi)
  .add(InboxApi)
  .add(TriggersApi)
  .add(RunsApi)
  .add(LinksApi)
  .add(PeopleApi)
  .add(MembersApi)
  .add(SettingsApi)
  .add(KeysApi)
  .add(AppsApi)
  .add(UsageApi)
  .add(SourcesApi)
  .add(TargetsApi)
  .add(DeliveriesApi)
  .annotate(OpenApi.Title, "Avazal API")
  .annotate(OpenApi.Description, LEDGER_API_DESCRIPTION) {}
