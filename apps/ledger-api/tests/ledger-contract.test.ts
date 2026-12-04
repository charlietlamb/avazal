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
const rpc = (operation: string, input: unknown, headers?: HeadersInit) =>
  new Request(`${ORIGIN}/v1/${operation}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(input),
  });

const withClient = (fetch: (request: Request) => Promise<Response>) =>
  Effect.acquireRelease(
    Effect.promise(async () => {
      const client = new Client({ name: "contract-test", version: "0.0.0" });
      await client.connect(
        new StreamableHTTPClientTransport(new URL("/mcp", ORIGIN), {
          fetch: (url, init) => fetch(new Request(url, init)),
        })
      );
      return client;
    }),
    (client) => Effect.promise(() => client.close())
  );

test("the advertised OpenAPI and six MCP tools round-trip every REST operation", () =>
  Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const fetch = yield* withApp;
        const response = yield* Effect.promise(() =>
          fetch(new Request(`${ORIGIN}/v1/openapi.json`))
        );
        expect(response.status).toBe(200);
        const spec: OpenApi.OpenAPISpec = yield* Effect.promise(() =>
          response.json()
        );
        const client = yield* withClient(fetch);

        yield* Effect.promise(async () => {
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

            expect(requestSchema).toBeDefined();
            expect(responseSchema).toBeDefined();
            expect(tool).toBeDefined();
            expect(
              validator.getValidator({
                ...requestSchema,
                components: spec.components,
              })(input).valid
            ).toBe(true);
            const rest = await fetch(rpc(operationId, input));
            expect(rest.status).toBe(200);
            const body: unknown = await rest.json();
            expect(body).toEqual(output);
            expect(
              validator.getValidator({
                ...responseSchema,
                components: spec.components,
              })(body).valid
            ).toBe(true);

            if (tool === undefined) {
              throw new Error(`Tool not listed: ${name}`);
            }
            expect(validator.getValidator(tool.inputSchema)(input).valid).toBe(
              true
            );
            const mcp = await client.callTool({ name, arguments: input });
            expect(mcp.structuredContent).toEqual(body);
          }
        });
      })
    )
  ));

test("malformed payloads, missing refs, and nonlocal requests are rejected", () =>
  Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const fetch = yield* withApp;
        const client = yield* withClient(fetch);
        yield* Effect.promise(async () => {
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
          expect(await notFound.json()).toEqual({
            _tag: "NotFound",
            hint: "Search for a visible event first.",
          });
          const mcpError = await client.callTool({
            name: "chain",
            arguments: { ref: "github:pr:missing" },
          });
          expect(mcpError).toMatchObject({
            isError: true,
            content: [
              {
                type: "text",
                text: expect.stringContaining(
                  "Search for a visible event first."
                ),
              },
            ],
          });

          expect(
            (
              await fetch(
                rpc(
                  "people.find",
                  { query: "Charlie" },
                  { Origin: "https://untrusted.example" }
                )
              )
            ).status
          ).toBe(403);
          expect(
            (
              await fetch(
                rpc(
                  "people.find",
                  { query: "Charlie" },
                  { Host: "untrusted.example" }
                )
              )
            ).status
          ).toBe(403);
          expect(
            (
              await fetch(
                new Request("http://untrusted.example/v1/openapi.json")
              )
            ).status
          ).toBe(403);
          expect(
            (
              await fetch(
                new Request(`${ORIGIN}/mcp`, { headers: { Origin: "null" } })
              )
            ).status
          ).toBe(403);
        });
      })
    )
  ));
