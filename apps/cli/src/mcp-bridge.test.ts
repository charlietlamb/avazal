import { afterAll, describe, expect, test } from "bun:test";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { PassThrough } from "node:stream";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { relay } from "./mcp-bridge";

const agents: string[] = [];

const desktop = createServer(async (request, response) => {
  agents.push(request.headers["user-agent"] ?? "");
  const server = new McpServer({ name: "desktop", version: "0.0.0" });
  server.registerTool("ping", { description: "Ping" }, () => ({
    content: [{ type: "text", text: "pong" }],
  }));
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });
  await server.connect(transport);
  await transport.handleRequest(request, response);
});
await new Promise<void>((ready) => desktop.listen(0, "127.0.0.1", ready));
const port = (desktop.address() as AddressInfo).port;

afterAll(() => desktop.close());

const open = (url: string) => {
  const input = new PassThrough();
  const output = new PassThrough();
  const lines: unknown[] = [];
  let buffered = "";
  output.on("data", (chunk: Buffer) => {
    buffered += chunk.toString();
    const parts = buffered.split("\n");
    buffered = parts.pop() ?? "";
    lines.push(...parts.map((line) => JSON.parse(line)));
  });
  const closed = relay({ url: new URL(url), client: "codex", input, output });
  const reply = async (id: number) => {
    for (let tries = 0; tries < 200; tries++) {
      const found = lines.find((line) => (line as { id?: number }).id === id);
      if (found !== undefined) {
        return found;
      }
      await Bun.sleep(10);
    }
    throw new Error(`no reply to ${id}`);
  };
  const send = (message: object) =>
    input.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
  const close = () => {
    input.end();
    return closed;
  };
  return { reply, send, close };
};

const INITIALIZE = {
  id: 1,
  method: "initialize",
  params: {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "test", version: "0.0.0" },
  },
};

describe("relay", () => {
  test("forwards stdio MCP to the desktop and names the client", async () => {
    const bridge = open(`http://127.0.0.1:${port}/mcp`);
    bridge.send(INITIALIZE);
    expect(await bridge.reply(1)).toMatchObject({
      result: { serverInfo: { name: "desktop" } },
    });
    bridge.send({ id: 2, method: "tools/list" });
    expect(await bridge.reply(2)).toMatchObject({
      result: { tools: [{ name: "ping" }] },
    });
    expect(agents).toContain("codex/avazal-cli");
    await bridge.close();
  });

  test("answers every request when the desktop app is closed", async () => {
    const bridge = open("http://127.0.0.1:1/mcp");
    bridge.send(INITIALIZE);
    expect(await bridge.reply(1)).toMatchObject({
      error: {
        code: -32_000,
        message: expect.stringContaining("Open the Avazal"),
      },
    });
    await bridge.close();
  });
});
