import { makeCliOperations } from "@avazal/agent-api/cli-operations";
import { publicOperations } from "@avazal/ledger/api/catalog";
import { API_PATH } from "@avazal/ledger/api/operation";
import { LEDGER_SCOPE_LABELS } from "@avazal/ledger/schema/oauth-scopes";

export const ledgerOperations = makeCliOperations({
  base: API_PATH,
  operations: publicOperations,
  scopeLabel: (scope) =>
    scope === null ? "any key" : LEDGER_SCOPE_LABELS[scope],
});
