import { describe, expect, test } from "bun:test";
import { AGENT_SCOPES, READ_SCOPES } from "@avazal/schema/agents/agent-scopes";
import { agentOperations } from "@avazal/schema/public/catalog";
import {
  allMcpTools,
  mcpTools,
  operationCall,
  toolActions,
} from "@avazal/schema/public/mcp-tool-schema";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { Either } from "effect";
import { makeMcpServer } from "../../src/public/mcp/mcp-server";
import { describeWorkflowTool } from "../../src/public/mcp/workflow-toolset";

const MAX_TOOLS = 20;
const MAX_LIST_BYTES = 42_500;
const MAX_TOOL_BYTES = 7000;

const sizeOf = (value: unknown) => Buffer.byteLength(JSON.stringify(value));
const listed = mcpTools(AGENT_SCOPES).map(describeWorkflowTool);

const toolNamed = (name: string) => {
  const tool = allMcpTools().find((each) => each.name === name);
  if (tool === undefined) {
    throw new Error(`no tool ${name}`);
  }
  return tool;
};

describe("MCP server info", () => {
  test("initialize names the Avazal icon and website", async () => {
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    const server = makeMcpServer(
      () => Promise.resolve(new Response("null")),
      READ_SCOPES,
      null
    );
    const client = new Client({ name: "test", version: "1.0.0" });
    await server.connect(serverSide);
    await client.connect(clientSide);
    expect(client.getServerVersion()).toMatchObject({
      websiteUrl: "https://www.avazal.com",
      icons: expect.arrayContaining([
        expect.objectContaining({ src: "https://www.avazal.com/icon.png" }),
      ]),
    });
    await client.close();
  });
});

describe("workflow MCP tools", () => {
  test(`a full key sees at most ${MAX_TOOLS} tools`, () => {
    expect(listed.length).toBeLessThanOrEqual(MAX_TOOLS);
  });

  test(`the whole tools/list stays under ${MAX_LIST_BYTES} bytes`, () => {
    expect(sizeOf({ tools: listed })).toBeLessThanOrEqual(MAX_LIST_BYTES);
  });

  test(`no tool is over ${MAX_TOOL_BYTES} bytes`, () => {
    const over = listed
      .filter((tool) => sizeOf(tool) > MAX_TOOL_BYTES)
      .map((tool) => `${tool.name} ${sizeOf(tool)}`);
    expect(over).toEqual([]);
  });

  test("every agent operation is reachable through exactly one tool action", () => {
    const reached = toolActions().map(({ operation }) => operation.name);
    expect(reached.toSorted()).toEqual(
      agentOperations()
        .map(({ name }) => name)
        .toSorted()
    );
  });

  test("a read-only key sees only read actions, besides the run tools any key has", () => {
    const actions = mcpTools(READ_SCOPES).flatMap((tool) => tool.actions);
    expect(
      actions
        .filter(({ operation }) => operation.scope !== null)
        .filter(({ operation }) => operation.risk !== "read")
        .map(({ operation }) => operation.name)
    ).toEqual([]);
    expect(
      actions
        .filter(({ operation }) => operation.risk !== "read")
        .map(({ tool }) => tool.name)
    ).toEqual(expect.arrayContaining(["run"]));
  });

  test("an action maps renamed fields onto its operation", () => {
    expect(
      operationCall(toolNamed("message"), {
        action: "react",
        id: "chcv_x@1.2",
        emoji: "eyes",
      })
    ).toEqual(
      Either.right({
        operation: expect.objectContaining({ name: "reactions_create" }),
        input: { target: "chcv_x@1.2", emoji: "eyes" },
      })
    );
  });

  test("a tool with a default action runs it when action is left out", () => {
    const call = operationCall(toolNamed("search"), { query: "launch" });
    expect(Either.getOrThrow(call)).toMatchObject({
      operation: { name: "search_query" },
      input: { q: "launch" },
    });
  });

  test("a field the action does not take says what it does take", () => {
    expect(
      operationCall(toolNamed("task"), { action: "delete", title: "x" })
    ).toEqual(
      Either.left("task with action delete doesn't take title. It takes: id.")
    );
  });
});
