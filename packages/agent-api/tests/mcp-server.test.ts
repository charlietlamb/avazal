import { describe, expect, test } from "bun:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { Either } from "effect";
import { makeAgentMcpHandler } from "../src/make-agent-mcp-handler";
import { makeAgentMcpServer } from "../src/make-agent-mcp-server";
import { makeCatalog } from "../src/make-catalog";
import { resourceTemplates } from "../src/mcp-resources";
import { operationsToolset } from "../src/operations-toolset";
import type { Rpc } from "../src/rpc";
import { ToyApi, toyScope } from "./toy-api";

const operations = makeCatalog(ToyApi, {
  base: "/v1",
  scope: toyScope,
}).agentOperations();

const info = { name: "toy", version: "1.0.0" };

const toyServer = (rpc: Rpc) =>
  makeAgentMcpServer({
    rpc,
    info,
    instructions: "Toy API",
    prompts: [],
    templates: resourceTemplates(operations),
    toolset: operationsToolset(operations, rpc),
  });

const connect = async (rpc: Rpc) => {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "1.0.0" });
  await toyServer(rpc).connect(serverSide);
  await client.connect(clientSide);
  return client;
};

const answer: Rpc = () => Promise.resolve(Response.json({ items: ["a", "b"] }));

describe("makeAgentMcpServer", () => {
  test("lists one tool per operation with its schemas and hints", async () => {
    const client = await connect(answer);
    const { tools } = await client.listTools();
    expect(tools.map(({ name }) => name)).toEqual(["pings_list"]);
    expect(tools[0]?.annotations?.readOnlyHint).toBe(true);
    expect(tools[0]?.outputSchema?.type).toBe("object");
    await client.close();
  });

  test("calls an operation through the API and returns structured content", async () => {
    const seen: string[] = [];
    const client = await connect((path, body) => {
      seen.push(`${path} ${JSON.stringify(body)}`);
      return answer(path, body);
    });
    const result = await client.callTool({
      name: "pings_list",
      arguments: { limit: 2 },
    });
    expect(seen).toEqual(['/v1/pings.list {"limit":2}']);
    expect(result.structuredContent).toEqual({ items: ["a", "b"] });
    await client.close();
  });

  test("reads a resource template and lists no resources by default", async () => {
    const client = await connect(answer);
    const { resourceTemplates: templates } =
      await client.listResourceTemplates();
    expect(templates.map(({ uriTemplate }) => uriTemplate)).toEqual([
      "avazal://pings/",
    ]);
    expect((await client.listResources()).resources).toEqual([]);
    await client.close();
  });
});

describe("makeAgentMcpHandler", () => {
  const handler = makeAgentMcpHandler({
    api: () => Promise.resolve(Response.json({})),
    credentials: { added: {}, forwarded: ["authorization"] },
    authenticate: () => Promise.resolve(Either.right("session")),
    makeServer: (rpc) => toyServer(rpc),
  });

  test("accepts only POST", async () => {
    const response = await handler(new Request("http://x/mcp"));
    expect(response.status).toBe(405);
  });

  test("refuses a foreign origin", async () => {
    const response = await handler(
      new Request("http://x/mcp", {
        method: "POST",
        headers: { origin: "http://elsewhere" },
      })
    );
    expect(response.status).toBe(403);
  });

  test("answers a tools/list request over the web transport", async () => {
    const response = await handler(
      new Request("http://x/mcp", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/list",
          params: {},
        }),
      })
    );
    const body = (await response.json()) as {
      result: { tools: { name: string }[] };
    };
    expect(body.result.tools.map(({ name }) => name)).toEqual(["pings_list"]);
  });
});
