import { timingSafeEqual } from "node:crypto";
import { MCP_PATH } from "../api/endpoints";

export const AGENT_PORT = 3093;
export const AGENT_ORIGIN = `http://127.0.0.1:${AGENT_PORT}`;
export const AGENT_MCP_URL = `${AGENT_ORIGIN}${MCP_PATH}`;
export const AGENT_HOST_ROUTE = "/agent-host";
export const AGENT_ALIVE_ROUTE = "/agent-alive";
export const AGENT_TURN_ROUTE = "/eve/v1/turn";
export const AGENT_CANCEL_ROUTE = "/eve/v1/cancel";
export const HANDOFF_HEADER = "x-avazal-handoff";

export const UNAVAILABLE_REPLY =
  "can't reach the ledger right now, try again in a minute";

export const handedOff = (handoff: string, request: Request) => {
  const expected = Buffer.from(handoff);
  const given = Buffer.from(request.headers.get(HANDOFF_HEADER) ?? "");
  return given.length === expected.length && timingSafeEqual(given, expected);
};

export interface AgentReply {
  readonly channel: string;
  readonly reason: string;
  readonly teamId: string;
  readonly text: string;
  readonly threadTs?: string;
  readonly userId?: string;
}

export interface AgentActivity {
  readonly key: string;
  readonly kind: "turn" | "call";
  readonly open: boolean;
  readonly runId: string;
}

export interface AgentCalls {
  readonly botToken: (teamId: string | undefined) => Promise<string>;
  readonly permalinks: (teamId: string, text: string) => Promise<string>;
  readonly sent: (reply: AgentReply) => Promise<void>;
  readonly timeZone: (teamId: string, userId: string) => Promise<string>;
}

export interface AgentHost extends AgentCalls {
  readonly askerToken: (teamId: string, userId: string) => Promise<string>;
  readonly verify: (request: Request) => boolean;
  readonly watch: (activity: AgentActivity) => void;
}

const HOST = Symbol.for("@avazal/ledger/AgentHost");

type WithHost = typeof globalThis & { [HOST]?: AgentHost };

export const setAgentHost = (host: AgentHost) => {
  (globalThis as WithHost)[HOST] = host;
};

export const agentHost = (): AgentHost => {
  const host = (globalThis as WithHost)[HOST];
  if (host === undefined) {
    throw new Error("The Ledger agent runs only inside its agent process.");
  }
  return host;
};
