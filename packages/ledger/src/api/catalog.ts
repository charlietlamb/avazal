import type { ApiOperation } from "@avazal/agent-api/api-operation";
import { makeCatalog } from "@avazal/agent-api/make-catalog";
import type { LedgerScope } from "../schema/oauth-scopes";
import { LedgerApi } from "./ledger-api";
import { API_PATH, scopeOf } from "./operation";

export type LedgerOperation = ApiOperation<LedgerScope | null>;

export const {
  agentOperations,
  operationName,
  operationNamed,
  publicOperations,
  requiredScopes,
} = makeCatalog(LedgerApi, { base: API_PATH, scope: scopeOf });
