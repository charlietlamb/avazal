import type { Fetch } from "../http/server-busy";

const EVENTS_PATH = "/webhooks/slack/events";

const retryable = (result: PromiseSettledResult<Response>) =>
  result.status === "rejected" ||
  result.value.status === 429 ||
  result.value.status >= 500;

export const withSlackLedger =
  (workspace: Fetch, ledger: Fetch): Fetch =>
  async (request) => {
    if (
      request.method !== "POST" ||
      new URL(request.url).pathname !== EVENTS_PATH
    ) {
      return workspace(request);
    }
    const delivery = new Request(request.url, request.clone());
    const [workspaceResult, ledgerResult] = await Promise.allSettled([
      Promise.resolve().then(() => workspace(request)),
      Promise.resolve().then(() => ledger(delivery)),
    ]);
    if (workspaceResult.status === "rejected") {
      throw workspaceResult.reason;
    }
    if (!workspaceResult.value.ok) {
      return workspaceResult.value;
    }
    return retryable(ledgerResult)
      ? new Response(null, { status: 503 })
      : workspaceResult.value;
  };
