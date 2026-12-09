import { AGENT_CANCEL_ROUTE, agentHost } from "@avazal/ledger/agent/agent-host";
import { defineChannel, POST } from "eve/channels";
import { getRun } from "eve/workflow/api";

export default defineChannel({
  routes: [
    POST(`${AGENT_CANCEL_ROUTE}/:runId`, async (request, { params }) => {
      if (!(agentHost().verify(request) && params.runId)) {
        return new Response(null, { status: 403 });
      }
      await getRun(params.runId).cancel();
      return new Response(null, { status: 204 });
    }),
  ],
});
