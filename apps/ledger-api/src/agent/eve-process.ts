import {
  AGENT_ALIVE_ROUTE,
  AGENT_HOST_ROUTE,
  AGENT_ORIGIN,
  type AgentCalls,
  HANDOFF_HEADER,
  handedOff,
  setAgentHost,
} from "@avazal/ledger/agent/agent-host";
import type { Watched } from "./eve-watch";

type Handler = (request: Request) => Promise<Response>;

const handoff = process.env.AGENT_HANDOFF ?? "";
const bundle = process.env.AGENT_BUNDLE ?? "";

const open = new Map<string, Watched>();

const call =
  (method: keyof AgentCalls) =>
  async (...args: unknown[]) => {
    const response = await fetch(
      `${AGENT_ORIGIN}${AGENT_HOST_ROUTE}/${method}`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          [HANDOFF_HEADER]: handoff,
        },
        body: JSON.stringify(args),
      }
    );
    if (!response.ok) {
      throw new Error(`agent host ${method} answered ${response.status}`);
    }
    return ((await response.json()) as { value: never }).value;
  };

setAgentHost({
  askerToken: call("askerToken"),
  botToken: call("botToken"),
  sent: call("sent"),
  timeZone: call("timeZone"),
  verify: (request) => handedOff(handoff, request),
  watch: ({ key, kind, open: opened, runId }) => {
    if (opened) {
      open.set(key, { kind, runId, since: Date.now() });
    } else {
      open.delete(key);
    }
  },
});

process.on("disconnect", () => process.exit(0));

let app: { fetch: Handler } | undefined;

const server = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  fetch: (request) => {
    if (new URL(request.url).pathname === AGENT_ALIVE_ROUTE) {
      return Response.json([...open.values()]);
    }
    return app === undefined
      ? new Response(null, { status: 503 })
      : app.fetch(request);
  },
});

Object.assign(process.env, {
  PORT: String(server.port),
  WORKFLOW_LOCAL_BASE_URL: server.url.origin,
});
({ default: app } = (await import(bundle)) as { default: { fetch: Handler } });
process.send?.(server.url.origin);
