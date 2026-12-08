import { MCP_PATH } from "../api/endpoints";

export const AGENT_PORT = 3093;
export const AGENT_ORIGIN = `http://127.0.0.1:${AGENT_PORT}`;
export const AGENT_MCP_URL = `${AGENT_ORIGIN}${MCP_PATH}`;
export const AGENT_TURN_ROUTE = "/eve/v1/turn";

export interface AgentReply {
  readonly channel: string;
  readonly reason: string;
  readonly teamId: string;
  readonly text: string;
  readonly threadTs?: string;
  readonly userId?: string;
}

export interface AgentHost {
  readonly askerToken: (teamId: string, userId: string) => Promise<string>;
  readonly botToken: (teamId: string | undefined) => Promise<string>;
  readonly sent: (reply: AgentReply) => Promise<void>;
  readonly timeZone: (teamId: string, userId: string) => Promise<string>;
  readonly verify: (request: Request) => boolean;
}

const HOST = Symbol.for("@avazal/ledger/AgentHost");

type WithHost = typeof globalThis & { [HOST]?: AgentHost };

export const setAgentHost = (host: AgentHost) => {
  (globalThis as WithHost)[HOST] = host;
};

export const agentHost = (): AgentHost => {
  const host = (globalThis as WithHost)[HOST];
  if (host === undefined) {
    throw new Error("The Ledger agent runs only inside the Ledger API.");
  }
  return host;
};
