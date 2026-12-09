import { describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { makeAgentConfigs } from "./agent-configs";

const CLI = { command: "/Apps/Avazal.app/bin/avazal", args: [] };

const home = () => mkdtemp(join(tmpdir(), "agent-configs-"));

describe("makeAgentConfigs", () => {
  test("nothing is added in an empty home", async () => {
    const configs = makeAgentConfigs(CLI, await home());
    expect(await configs.status()).toEqual([
      { agent: "claude-code", added: false },
      { agent: "codex", added: false },
      { agent: "cursor", added: false },
    ]);
  });

  test("Claude Code keeps its other settings", async () => {
    const dir = await home();
    const file = join(dir, ".claude.json");
    await writeFile(
      file,
      JSON.stringify({ theme: "dark", mcpServers: { paper: { type: "http" } } })
    );
    const configs = makeAgentConfigs(CLI, dir);
    await configs.set({ agent: "claude-code", added: true });
    expect(JSON.parse(await readFile(file, "utf8"))).toEqual({
      theme: "dark",
      mcpServers: {
        paper: { type: "http" },
        "avazal-workspace": {
          type: "stdio",
          command: CLI.command,
          args: ["mcp", "--client", "claude-code"],
          env: {},
        },
      },
    });
    expect((await configs.status())[0]).toEqual({
      agent: "claude-code",
      added: true,
    });
  });

  test("Cursor's file is created when missing", async () => {
    const dir = await home();
    await makeAgentConfigs(CLI, dir).set({ agent: "cursor", added: true });
    expect(
      JSON.parse(await readFile(join(dir, ".cursor", "mcp.json"), "utf8"))
    ).toEqual({
      mcpServers: {
        "avazal-workspace": {
          command: CLI.command,
          args: ["mcp", "--client", "cursor"],
        },
      },
    });
  });

  test("Codex replaces only its own section", async () => {
    const dir = await home();
    process.env.CODEX_HOME = join(dir, ".codex");
    await mkdir(process.env.CODEX_HOME);
    const file = join(process.env.CODEX_HOME, "config.toml");
    await writeFile(
      file,
      [
        'model = "o3"',
        "",
        "[mcp_servers.avazal-workspace]",
        'command = "old"',
        "",
        "[mcp_servers.avazal-workspace.env]",
        'A = "1"',
        "",
        "[mcp_servers.paper]",
        'command = "paper"',
        "",
      ].join("\n")
    );
    await makeAgentConfigs(CLI, dir).set({ agent: "codex", added: true });
    expect(await readFile(file, "utf8")).toBe(
      [
        'model = "o3"',
        "",
        "[mcp_servers.paper]",
        'command = "paper"',
        "",
        "[mcp_servers.avazal-workspace]",
        `command = "${CLI.command}"`,
        'args = ["mcp", "--client", "codex"]',
        "",
      ].join("\n")
    );
    delete process.env.CODEX_HOME;
  });

  test("Remove takes out only Avazal and leaves missing files alone", async () => {
    const dir = await home();
    const file = join(dir, ".claude.json");
    await writeFile(
      file,
      JSON.stringify({ mcpServers: { paper: { type: "http" } } })
    );
    const configs = makeAgentConfigs(CLI, dir);
    await configs.set({ agent: "claude-code", added: true });
    await configs.set({ agent: "claude-code", added: false });
    await configs.set({ agent: "cursor", added: false });
    expect(JSON.parse(await readFile(file, "utf8"))).toEqual({
      mcpServers: { paper: { type: "http" } },
    });
    expect((await configs.status())[0]).toEqual({
      agent: "claude-code",
      added: false,
    });
    expect(
      readFile(join(dir, ".cursor", "mcp.json"), "utf8")
    ).rejects.toThrow();
  });
});
