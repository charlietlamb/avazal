import { expect } from "bun:test";
import { AGENT_KEYS_PATH } from "@avazal/schema/agents/agent-keys";
import type { AgentScope } from "@avazal/schema/agents/agent-scopes";
import { MCP_PATH } from "@avazal/schema/public/endpoints";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import {
  CallToolResultSchema,
  ListToolsResultSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { Effect, Schema } from "effect";
import { makeFetch } from "../../src/app";
import type { ApiCall } from "../api-client";
import { json } from "../chat/chat-write-harness";

const decodeKey = Schema.decodeUnknownSync(
  Schema.Struct({ secret: Schema.String })
);

export const mintKey = (call: ApiCall, ...scopes: readonly AgentScope[]) =>
  Effect.map(
    call(AGENT_KEYS_PATH, json("POST", { name: scopes.join(" "), scopes })),
    ({ status, body }) => {
      expect(status).toBe(201);
      return decodeKey(body).secret;
    }
  );

export const workspaceMcpOrigin = Effect.gen(function* () {
  const fetch = yield* makeFetch;
  const server = yield* Effect.acquireRelease(
    Effect.sync(() => Bun.serve({ hostname: "127.0.0.1", port: 0, fetch })),
    (server) => Effect.promise(() => server.stop(true))
  );
  return server.url;
});

export const connectMcp = (
  origin: URL,
  secret: string,
  mode: "workflow" | "operations" = "workflow",
  header: "authorization" | "x-api-key" = "authorization"
) =>
  Effect.gen(function* () {
    const client = yield* Effect.acquireRelease(
      Effect.sync(() => new Client({ name: "workspace-test", version: "1.0" })),
      (client) => Effect.promise(() => client.close())
    );
    const url = new URL(MCP_PATH, origin);
    if (mode === "operations") {
      url.searchParams.set("tools", "operations");
    }
    yield* Effect.promise(() =>
      client.connect(
        new StreamableHTTPClientTransport(url, {
          requestInit: {
            headers: {
              [header]:
                header === "authorization" ? `Bearer ${secret}` : secret,
            },
          },
        })
      )
    );
    return client;
  });

export const listToolNames = (client: Client) =>
  Effect.promise(async () => {
    const { tools } = await client.request(
      { method: "tools/list" },
      ListToolsResultSchema
    );
    return tools.map(({ name }) => name);
  });

export const toolText = (
  client: Client,
  name: string,
  args: Readonly<Record<string, unknown>>
) =>
  Effect.promise(async () => {
    const result = await client.request(
      { method: "tools/call", params: { name, arguments: args } },
      CallToolResultSchema
    );
    const content = result.content[0];
    if (content?.type !== "text") {
      throw new Error(`${name} did not return text`);
    }
    return { ...result, text: content.text };
  });

export const readTool = (
  client: Client,
  name: string,
  args: Readonly<Record<string, unknown>>
) =>
  Effect.map(toolText(client, name, args), ({ isError, text }) => {
    expect({ isError, text }).toMatchObject({ isError: false });
    return Schema.decodeUnknownSync(Schema.parseJson())(text);
  });

export const findItemId = (result: unknown, title: string) => {
  const { items } = Schema.decodeUnknownSync(
    Schema.Struct({
      items: Schema.Array(
        Schema.Struct({ id: Schema.String, title: Schema.String })
      ),
    })
  )(result);
  const found = items.find((item) => item.title === title);
  if (found === undefined) {
    throw new Error(`No MCP result titled ${title}`);
  }
  return found.id;
};
