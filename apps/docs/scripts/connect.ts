import { clientLabelOf } from "@avazal/schema/agents/pick-identity";
import {
  AGENT_CONFIG_FILES,
  APP_CLI_PATH,
  agentConfig,
  LOCAL_AGENTS,
  type LocalAgent,
} from "@avazal/schema/desktop/local-mcp";
import {
  API_KEY_ENV,
  API_KEY_EXAMPLE,
  API_ORIGIN,
} from "@avazal/schema/public/endpoints";
import {
  bearer,
  codexConfig,
  MCP_SERVER_NAME,
  mcpServersConfig,
  remoteMcpConfig,
  remoteMcpUrl,
} from "@avazal/schema/public/mcp-config";
import { codeGroup, fence, snippet } from "./markdown";

const APP_CLI = { command: APP_CLI_PATH, args: [] };

const languageOf = (agent: LocalAgent) => (agent === "codex" ? "toml" : "json");

const titleOf = (agent: LocalAgent, withFile: boolean) =>
  withFile
    ? `${clientLabelOf(agent)} (~/${AGENT_CONFIG_FILES[agent]})`
    : clientLabelOf(agent);

const REMOTE: Readonly<Record<LocalAgent, string>> = {
  "claude-code": [
    `claude mcp add --transport http ${MCP_SERVER_NAME} ${remoteMcpUrl()} \\`,
    `  --header "Authorization: ${bearer(`$${API_KEY_ENV}`)}"`,
  ].join("\n"),
  codex: codexConfig({
    url: remoteMcpUrl(),
    bearer_token_env_var: API_KEY_ENV,
  }),
  cursor: mcpServersConfig({
    url: remoteMcpUrl(),
    headers: { Authorization: bearer(API_KEY_EXAMPLE) },
  }),
};

export const remoteConfigSnippet = () =>
  snippet(fence("json", remoteMcpConfig(API_ORIGIN, API_KEY_EXAMPLE)));

export const remoteClientsSnippet = () =>
  snippet(
    codeGroup(
      LOCAL_AGENTS.map((agent) =>
        agent === "claude-code"
          ? fence("bash", REMOTE[agent], titleOf(agent, false))
          : fence(languageOf(agent), REMOTE[agent], titleOf(agent, true))
      )
    )
  );

export const cliLinkSnippet = () =>
  snippet(fence("bash", `ln -s ${APP_CLI_PATH} /usr/local/bin/avazal`));

export const localClientsSnippet = () =>
  snippet(
    codeGroup(
      LOCAL_AGENTS.map((agent) =>
        fence(
          languageOf(agent),
          agentConfig(agent, APP_CLI),
          titleOf(agent, true)
        )
      )
    )
  );
