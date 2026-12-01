import { Schema } from "effect";
import { MCP_PATH } from "../public/endpoints";
import { codexConfig, mcpServersConfig } from "../public/mcp-config";

export const LOCAL_MCP_PORT = 29_981;

export const APP_CLI_PATH =
  "/Applications/Avazal.app/Contents/Resources/bin/avazal";

export const APP_CLOSED_MESSAGE =
  "Avazal isn't running. Open the Avazal desktop app and try again.";

export const localMcpUrl = (handle?: string) =>
  `http://127.0.0.1:${LOCAL_MCP_PORT}${MCP_PATH}${handle === undefined ? "" : `/${handle}`}`;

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

export const agentCommand = (cli: CliCommand, agent: LocalAgent) => ({
  command: cli.command,
  args: [...cli.args, ...mcpArgs(agent)],
});

export const AGENT_CONFIG_FILES: Readonly<Record<LocalAgent, string>> = {
  "claude-code": ".claude.json",
  codex: ".codex/config.toml",
  cursor: ".cursor/mcp.json",
};

export type JsonAgent = Exclude<LocalAgent, "codex">;

export const JSON_ENTRIES: Readonly<
  Record<JsonAgent, (command: CliCommand) => Readonly<Record<string, unknown>>>
> = {
  "claude-code": (command) => ({ type: "stdio", ...command, env: {} }),
  cursor: (command) => ({ ...command }),
};

export const agentConfig = (agent: LocalAgent, cli: CliCommand) => {
  const command = agentCommand(cli, agent);
  return agent === "codex"
    ? codexConfig(command)
    : mcpServersConfig(JSON_ENTRIES[agent](command));
};
