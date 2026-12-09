import { AGENT_CANCEL_ROUTE, agentHost } from "@avazal/ledger/agent/agent-host";

export const SPIN_RUN = "wrun_spinning";
export const CANCELLED_ROUTE = "/fake/cancelled";

const cancelled: string[] = [];

const SPIN_AFTER_MS = 2000;

const spin = () => {
  agentHost().watch({
    key: "turn",
    kind: "turn",
    open: true,
    runId: SPIN_RUN,
  });
  setTimeout(() => {
    for (;;) {
      Math.random();
    }
  }, SPIN_AFTER_MS);
  return new Response(null, { status: 202 });
};

export default {
  fetch: (request: Request) => {
    const { pathname } = new URL(request.url);
    if (pathname === CANCELLED_ROUTE) {
      return Response.json(cancelled);
    }
    if (pathname.startsWith(`${AGENT_CANCEL_ROUTE}/`)) {
      cancelled.push(decodeURIComponent(pathname.split("/").at(-1) ?? ""));
      return new Response(null, { status: 204 });
    }
    return spin();
  },
};
