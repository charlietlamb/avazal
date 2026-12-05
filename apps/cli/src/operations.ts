import { makeCliOperations } from "@avazal/agent-api/cli-operations";
import { scopeLabel } from "@avazal/schema/agents/agent-scopes";
import { publicOperations } from "@avazal/schema/public/catalog";
import { API_PATH } from "@avazal/schema/public/endpoints";

export const {
  describe: describeOperation,
  find: findOperation,
  table: operationTable,
} = makeCliOperations({
  base: API_PATH,
  operations: publicOperations,
  scopeLabel,
});
