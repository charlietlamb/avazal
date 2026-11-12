import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import {
  type CliCommand,
  LOCAL_AGENTS,
  type LocalAgent,
  type LocalAgentState,
  mcpArgs,
} from "@avazal/schema/desktop/local-mcp";
import { Option, Schema } from "effect";
import { missingFile } from "../media/missing-file";

const SERVER = "avazal";
const TOML_SECTION = `[mcp_servers.${SERVER}]`;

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

const jsonConfig = (
  entry: (command: CliCommand) => Record<string, unknown>
): AgentConfig => ({
  added: (text) => text !== "" && SERVER in serversOf(decodeJson(text)),
  write: (text, command) => {
    const config = text === "" ? {} : decodeJson(text);
    const { [SERVER]: _replaced, ...others } = serversOf(config);
    const mcpServers =
      command === undefined ? others : { ...others, [SERVER]: entry(command) };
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
  write: (text, command) => {
    const kept = withoutSection(text);
    if (command === undefined) {
      return kept === "" ? "" : `${kept}\n`;
    }
    const section = [
      TOML_SECTION,
      `command = ${JSON.stringify(command.command)}`,
      `args = [${command.args.map((arg) => JSON.stringify(arg)).join(", ")}]`,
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

const addedIn = (agent: LocalAgent, text: string) => {
  try {
    return CONFIGS[agent].config.added(text);
  } catch {
    return false;
  }
};

export const makeAgentConfigs = (cli: CliCommand, home: string) => {
  const commandFor = (agent: LocalAgent): CliCommand => ({
    command: cli.command,
    args: [...cli.args, ...mcpArgs(agent)],
  });
  const pathOf = (agent: LocalAgent) => CONFIGS[agent].file(home);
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
        CONFIGS[agent].config.write(text, added ? commandFor(agent) : undefined)
      );
    },
  };
};

export type AgentConfigs = ReturnType<typeof makeAgentConfigs>;
