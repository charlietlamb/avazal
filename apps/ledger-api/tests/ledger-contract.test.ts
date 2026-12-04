import { expect, test } from "bun:test";
import type { OpenApi } from "@effect/platform";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { AjvJsonSchemaValidator } from "@modelcontextprotocol/sdk/validation/ajv";
import { ConfigProvider, Effect, Layer } from "effect";
import { makeLocalApp } from "../src/local-app";
import { LocalViewerLive } from "../src/local-config";
import { cases, orgId, store } from "./contract-cases";

const PORT = 3107;
const ORIGIN = `http://127.0.0.1:${PORT}`;
const services = Layer.merge(store, LocalViewerLive).pipe(
  Layer.provide(
    Layer.setConfigProvider(
      ConfigProvider.fromMap(new Map([["LEDGER_ORG_ID", orgId]]))
    )
  )
);
const withApp = makeLocalApp(PORT, services);
const rpc = (operation: string, input: unknown) =>
  new Request(`${ORIGIN}/v1/${operation}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });

type JsonSchema = Parameters<AjvJsonSchemaValidator["getValidator"]>[0];

type Fetch = (request: Request) => Promise<Response>;

const withLedger = (run: (fetch: Fetch, client: Client) => Promise<void>) =>
  Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const fetch = yield* withApp;
        const client = yield* Effect.acquireRelease(
          Effect.sync(
            () => new Client({ name: "ledger-contract-test", version: "0.0.0" })
          ),
          (client) => Effect.promise(() => client.close())
        );
        yield* Effect.promise(async () => {
          await client.connect(
            new StreamableHTTPClientTransport(new URL("/mcp", ORIGIN), {
              fetch: (url, init) => fetch(new Request(url, init)),
            })
          );
          await run(fetch, client);
        });
      })
    )
  );

test("OpenAPI and six MCP tools round-trip every REST operation", () =>
  withLedger(async (fetch, client) => {
    const response = await fetch(new Request(`${ORIGIN}/v1/openapi.json`));
    expect(response.status).toBe(200);
    const spec: OpenApi.OpenAPISpec = await response.json();
    const { tools } = await client.listTools();
    expect(tools.map(({ name }) => name).sort()).toEqual([
      "chain",
      "log",
      "people",
      "search",
      "timeline",
      "triggers",
    ]);
    expect(Object.keys(spec.paths)).toHaveLength(cases.length);
    const validator = new AjvJsonSchemaValidator();

    for (const [name, operationId, input, output, scope, risk] of cases) {
      const operation = spec.paths[`/v1/${operationId}`]?.post;
      expect(operation).toMatchObject({
        "x-ledger-scope": scope,
        "x-ledger-risk": risk,
      });
      const requestSchema =
        operation?.requestBody?.content["application/json"]?.schema;
      const responseSchema =
        operation?.responses[200]?.content?.["application/json"]?.schema;
      const tool = tools.find((item) => item.name === name);
      if (
        requestSchema === undefined ||
        responseSchema === undefined ||
        tool === undefined
      ) {
        throw new Error(`Missing published contract: ${operationId}`);
      }
      const openApiInput = { ...requestSchema, components: spec.components };
      const openApiOutput = { ...responseSchema, components: spec.components };
      expect(
        validator.getValidator(openApiInput as JsonSchema)(input).valid
      ).toBe(true);
      expect(validator.getValidator(tool.inputSchema)(input).valid).toBe(true);

      const rest = await fetch(rpc(operationId, input));
      expect(rest.status).toBe(200);
      const body: unknown = await rest.json();
      expect(body).toEqual(output);
      expect(
        validator.getValidator(openApiOutput as JsonSchema)(body).valid
      ).toBe(true);

      const mcp = await client.callTool({ name, arguments: input });
      expect(mcp.structuredContent).toEqual(body);
    }
  }));

test("malformed payloads and missing refs retain their REST and MCP errors", () =>
  withLedger(async (fetch, client) => {
    await client.listTools();
    for (const [path, input] of [
      ["people.find", { query: "" }],
      ["people.find", { query: "Charlie", orgId: "org_other" }],
      ["triggers.delete", { op: "list" }],
    ] as const) {
      expect((await fetch(rpc(path, input))).status).toBe(400);
    }
    const notFound = await fetch(
      rpc("chains.get", { ref: "github:pr:missing" })
    );
    expect(notFound.status).toBe(404);
    const hint = "Search for a visible event first.";
    expect(await notFound.json()).toEqual({ _tag: "NotFound", hint });
    const mcp = await client.callTool({
      name: "chain",
      arguments: { ref: "github:pr:missing" },
    });
    expect(mcp).toMatchObject({
      isError: true,
      content: [{ type: "text", text: expect.stringContaining(hint) }],
    });
  }));

test("only loopback hosts and same-origin browser requests can reach the API", () =>
  withLedger(async (fetch) => {
    const path = "/v1/openapi.json";
    for (const request of [
      new Request(`${ORIGIN}${path}`, {
        headers: { Origin: "https://untrusted.example" },
      }),
      new Request(`${ORIGIN}${path}`, {
        headers: { Host: "untrusted.example" },
      }),
      new Request(`http://untrusted.example${path}`),
      new Request(`${ORIGIN}/mcp`, { headers: { Origin: "null" } }),
    ]) {
      expect((await fetch(request)).status).toBe(403);
    }
    expect(
      (
        await fetch(
          new Request(`${ORIGIN}${path}`, { headers: { Origin: ORIGIN } })
        )
      ).status
    ).toBe(200);
  }));
