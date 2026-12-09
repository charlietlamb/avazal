import {
  AGENT_ALIVE_ROUTE,
  AGENT_HOST_ROUTE,
  AGENT_ORIGIN,
  type AgentCalls,
  HANDOFF_HEADER,
  handedOff,
  setAgentHost,
} from "@avazal/ledger/agent/agent-host";
import { MCP_PATH } from "@avazal/ledger/api/endpoints";
import { type Layer, ManagedRuntime } from "effect";
import type { EveSignal, Watched } from "./eve-watch";
import { LedgerMcp, LedgerMcpLive } from "./ledger-mcp";

type Handler = (request: Request) => Promise<Response>;

const signal = (message: EveSignal) => process.send?.(message);

const call =
  (handoff: string, method: keyof AgentCalls) =>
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

export const runEveProcess = async <E>(ledger: Layer.Layer<LedgerMcp, E>) => {
  const handoff = process.env.AGENT_HANDOFF ?? "";
  const bundle = process.env.AGENT_BUNDLE ?? "";
  const open = new Map<string, Watched>();
  let app: { fetch: Handler } | undefined;
  let mcp: Handler | undefined;

  process.on("disconnect", () => process.exit(0));

  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: (request) => {
      const { pathname } = new URL(request.url);
      if (pathname === AGENT_ALIVE_ROUTE) {
        return Response.json([...open.values()]);
      }
      const handler = pathname === MCP_PATH ? mcp : app?.fetch;
      return handler === undefined
        ? new Response(null, { status: 503 })
        : handler(request);
    },
  });

  const tools = await ManagedRuntime.make(ledger).runPromise(LedgerMcp);
  mcp = tools.handle;

  setAgentHost({
    askerToken: tools.askerToken,
    botToken: call(handoff, "botToken"),
    permalinks: call(handoff, "permalinks"),
    sent: call(handoff, "sent"),
    timeZone: call(handoff, "timeZone"),
    verify: (request) => handedOff(handoff, request),
    watch: ({ key, kind, open: opened, runId }) => {
      if (opened) {
        open.set(key, { kind, runId, since: Date.now() });
        signal({ opened: runId });
      } else {
        open.delete(key);
      }
    },
  });

  Object.assign(process.env, {
    PORT: String(server.port),
    WORKFLOW_LOCAL_BASE_URL: server.url.origin,
  });
  ({ default: app } = (await import(bundle)) as {
    default: { fetch: Handler };
  });
  signal({ origin: server.url.origin });
};

if (import.meta.main) {
  await runEveProcess(LedgerMcpLive);
}
