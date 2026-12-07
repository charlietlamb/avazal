import type { ApiOperation } from "@avazal/agent-api/api-operation";
import { makeCatalog } from "@avazal/agent-api/make-catalog";
import type { LedgerScope } from "../schema/oauth-scopes";
import { LedgerApi } from "./ledger-api";
import { API_PATH, scopeOf } from "./operation";

export type LedgerOperation = ApiOperation<LedgerScope | null>;

const MCP_TOOLS: ReadonlySet<string> = new Set([
  "events_search",
  "work_list",
  "people_find",
  "timeline_get",
  "entities_get",
  "events_get",
  "work_get",
  "links_list",
  "inbox_list",
  "inbox_counts",
  "inbox_get",
]);

export const { operationName, operationNamed, publicOperations } = makeCatalog(
  LedgerApi,
  { base: API_PATH, scope: scopeOf }
);

export const mcpOperations = () =>
  publicOperations().filter(
    ({ name, personOnly }) => !personOnly && MCP_TOOLS.has(name)
  );
