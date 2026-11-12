import { Schema } from "effect";

export const LOCAL_MCP_PORT = 29_981;

export const localMcpUrl = (handle?: string) =>
  `http://127.0.0.1:${LOCAL_MCP_PORT}/mcp${handle === undefined ? "" : `/${handle}`}`;

export const LocalAgent = Schema.Literal("claude-code", "codex", "cursor");
export type LocalAgent = typeof LocalAgent.Type;

export const LOCAL_AGENTS = LocalAgent.literals;

export const LocalAgentState = Schema.Struct({
  agent: LocalAgent,
  added: Schema.Boolean,
});
export type LocalAgentState = typeof LocalAgentState.Type;

export const CliCommand = Schema.Struct({
  command: Schema.String,
  args: Schema.Array(Schema.String),
});
export type CliCommand = typeof CliCommand.Type;

export const mcpArgs = (client?: string) =>
  client === undefined ? ["mcp"] : ["mcp", "--client", client];
