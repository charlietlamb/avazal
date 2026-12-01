import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import {
  AGENT_CONFIG_FILES,
  agentCommand,
  type CliCommand,
  JSON_ENTRIES,
  type JsonAgent,
  LOCAL_AGENTS,
  type LocalAgent,
  type LocalAgentState,
} from "@avazal/schema/desktop/local-mcp";
import {
  CODEX_SECTION,
  codexConfig,
  MCP_SERVER_NAME,
} from "@avazal/schema/public/mcp-config";
import { Option, Schema } from "effect";
import { missingFile } from "../media/missing-file";

const JsonRecord = Schema.Record({ key: Schema.String, value: Schema.Unknown });
const decodeJson = Schema.decodeUnknownSync(Schema.parseJson(JsonRecord));
const decodeRecord = Schema.decodeUnknownOption(JsonRecord);

const readText = (file: string) =>
  readFile(file, "utf8").catch((error: unknown) => {
    if (missingFile(error)) {
      return "";
    }
    throw error;
  });

const writeText = async (file: string, text: string) => {
  const mode = await stat(file).then(
    (found) => found.mode % 0o1000,
    () => 0o600
  );
  await mkdir(dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  await writeFile(temp, text, { mode });
  await rename(temp, file);
};

const serversOf = (config: Record<string, unknown>) =>
  Option.getOrElse(
    decodeRecord(config.mcpServers),
    (): Readonly<Record<string, unknown>> => ({})
  );

interface AgentConfig {
  readonly added: (text: string) => boolean;
  readonly write: (text: string, command: CliCommand | undefined) => string;
}

const jsonConfig = (agent: JsonAgent): AgentConfig => ({
  added: (text) =>
    text !== "" && MCP_SERVER_NAME in serversOf(decodeJson(text)),
  write: (text, command) => {
    const config = text === "" ? {} : decodeJson(text);
    const { [MCP_SERVER_NAME]: _replaced, ...others } = serversOf(config);
    const mcpServers =
      command === undefined
        ? others
        : { ...others, [MCP_SERVER_NAME]: JSON_ENTRIES[agent](command) };
    return `${JSON.stringify({ ...config, mcpServers }, null, 2)}\n`;
  },
});

const inSection = (line: string) =>
  line === CODEX_SECTION || line.startsWith(`[mcp_servers.${MCP_SERVER_NAME}.`);

const withoutSection = (text: string) => {
  let skipping = false;
  return text
    .split("\n")
    .filter((line) => {
      const trimmed = line.trim();
      if (trimmed.startsWith("[")) {
        skipping = inSection(trimmed);
      }
      return !skipping;
    })
    .join("\n")
    .trimEnd();
};

const tomlConfig: AgentConfig = {
  added: (text) =>
    text.split("\n").some((line) => line.trim() === CODEX_SECTION),
  write: (text, command) => {
    const kept = withoutSection(text);
    if (command === undefined) {
      return kept === "" ? "" : `${kept}\n`;
    }
    return `${kept === "" ? "" : `${kept}\n\n`}${codexConfig(command)}\n`;
  },
};

const CONFIGS: Record<LocalAgent, AgentConfig> = {
  "claude-code": jsonConfig("claude-code"),
  codex: tomlConfig,
  cursor: jsonConfig("cursor"),
};

const fileOf = (agent: LocalAgent, home: string) => {
  const codexHome = process.env.CODEX_HOME;
  return agent === "codex" && codexHome !== undefined
    ? join(codexHome, basename(AGENT_CONFIG_FILES.codex))
    : join(home, AGENT_CONFIG_FILES[agent]);
};

const addedIn = (agent: LocalAgent, text: string) => {
  try {
    return CONFIGS[agent].added(text);
  } catch {
    return false;
  }
};

export const makeAgentConfigs = (cli: CliCommand, home: string) => {
  const pathOf = (agent: LocalAgent) => fileOf(agent, home);
  return {
    status: () =>
      Promise.all(
        LOCAL_AGENTS.map(async (agent) => ({
          agent,
          added: addedIn(agent, await readText(pathOf(agent))),
        }))
      ),
    set: async ({ agent, added }: LocalAgentState) => {
      const path = pathOf(agent);
      const text = await readText(path);
      if (!(added || addedIn(agent, text))) {
        return;
      }
      await writeText(
        path,
        CONFIGS[agent].write(text, added ? agentCommand(cli, agent) : undefined)
      );
    },
  };
};

export type AgentConfigs = ReturnType<typeof makeAgentConfigs>;
