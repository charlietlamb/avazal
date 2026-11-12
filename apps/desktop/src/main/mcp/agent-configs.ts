import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import {
  type CliCommand,
  LOCAL_AGENTS,
  type LocalAgent,
  mcpArgs,
} from "@avazal/schema/desktop/local-mcp";
import { Schema } from "effect";
import { missingFile } from "../media/missing-file";

const SERVER = "avazal";
const TOML_SECTION = `[mcp_servers.${SERVER}]`;

const JsonObject = Schema.parseJson(
  Schema.Record({ key: Schema.String, value: Schema.Unknown })
);
const decodeJson = Schema.decodeUnknownSync(JsonObject);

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

const serversOf = (config: Record<string, unknown>) => {
  const servers = config.mcpServers;
  return typeof servers === "object" && servers !== null ? servers : {};
};

interface AgentConfig {
  readonly add: (text: string, command: CliCommand) => string;
  readonly added: (text: string) => boolean;
}

const jsonConfig = (
  entry: (command: CliCommand) => Record<string, unknown>
): AgentConfig => ({
  added: (text) => text !== "" && SERVER in serversOf(decodeJson(text)),
  add: (text, command) => {
    const config = text === "" ? {} : decodeJson(text);
    const mcpServers = { ...serversOf(config), [SERVER]: entry(command) };
    return `${JSON.stringify({ ...config, mcpServers }, null, 2)}\n`;
  },
});

const inSection = (line: string) =>
  line === TOML_SECTION || line.startsWith(`[mcp_servers.${SERVER}.`);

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
    text.split("\n").some((line) => line.trim() === TOML_SECTION),
  add: (text, { command, args }) => {
    const kept = withoutSection(text);
    const section = [
      TOML_SECTION,
      `command = ${JSON.stringify(command)}`,
      `args = [${args.map((arg) => JSON.stringify(arg)).join(", ")}]`,
    ].join("\n");
    return `${kept === "" ? "" : `${kept}\n\n`}${section}\n`;
  },
};

const CONFIGS: Record<
  LocalAgent,
  { readonly file: (home: string) => string; readonly config: AgentConfig }
> = {
  "claude-code": {
    file: (home) => join(home, ".claude.json"),
    config: jsonConfig((command) => ({ type: "stdio", ...command, env: {} })),
  },
  codex: {
    file: (home) =>
      join(process.env.CODEX_HOME ?? join(home, ".codex"), "config.toml"),
    config: tomlConfig,
  },
  cursor: {
    file: (home) => join(home, ".cursor", "mcp.json"),
    config: jsonConfig((command) => ({ ...command })),
  },
};

export const makeAgentConfigs = (cli: CliCommand, home: string) => {
  const commandFor = (agent: LocalAgent): CliCommand => ({
    command: cli.command,
    args: [...cli.args, ...mcpArgs(agent)],
  });
  const added = (agent: LocalAgent) =>
    readText(CONFIGS[agent].file(home)).then((text) => {
      try {
        return CONFIGS[agent].config.added(text);
      } catch {
        return false;
      }
    });
  return {
    status: () =>
      Promise.all(
        LOCAL_AGENTS.map(async (agent) => ({
          agent,
          added: await added(agent),
        }))
      ),
    add: async (agent: LocalAgent) => {
      const { file, config } = CONFIGS[agent];
      const path = file(home);
      await writeText(
        path,
        config.add(await readText(path), commandFor(agent))
      );
    },
  };
};

export type AgentConfigs = ReturnType<typeof makeAgentConfigs>;
