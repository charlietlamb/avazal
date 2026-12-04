import { expect, test } from "bun:test";
import type { OpenApi } from "@effect/platform";
import { AjvJsonSchemaValidator } from "@modelcontextprotocol/sdk/validation/ajv";
import { cases } from "./contract-cases";
import { ORIGIN, rpc, withLedger } from "./contract-server";

type JsonSchema = Parameters<AjvJsonSchemaValidator["getValidator"]>[0];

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
    const triggerInputs = ["list", "create", "update", "delete"].map(
      (op) =>
        spec.paths[`/v1/triggers.${op}`]?.post?.requestBody?.content[
          "application/json"
        ]?.schema
    );
    expect(
      tools.find(({ name }) => name === "triggers")?.inputSchema.anyOf
    ).toEqual(triggerInputs);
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

test("REST and MCP reject malformed payloads, invalid cursors, and missing refs", () =>
  withLedger(async (fetch, client) => {
    await client.listTools();
    for (const [path, input] of [
      ["people.find", { query: "" }],
      ["people.find", { query: "Charlie", orgId: "org_other" }],
      ["triggers.delete", { op: "list" }],
      ["events.search", { from: "2025-02-30T00:00:00Z" }],
      ["timeline.get", { person: "per_charlie", to: "2025-01-01T24:00:00Z" }],
    ] as const) {
      expect((await fetch(rpc(path, input))).status).toBe(400);
    }
    for (const [path, tool, input, status, tag, hint] of [
      [
        "timeline.get",
        "timeline",
        { person: "per_charlie", cursor: "stale" },
        400,
        "InvalidQuery",
        "Use the returned nextCursor.",
      ],
      [
        "events.search",
        "search",
        { cursor: "stale" },
        400,
        "InvalidQuery",
        "Use the returned nextCursor.",
      ],
      [
        "chains.get",
        "chain",
        { ref: "github:pr:missing" },
        404,
        "NotFound",
        "Search for a visible event first.",
      ],
      [
        "triggers.delete",
        "triggers",
        { op: "delete", id: "trg_missing" },
        404,
        "NotFound",
        "List existing triggers.",
      ],
    ] as const) {
      const response = await fetch(rpc(path, input));
      expect(response.status).toBe(status);
      expect(await response.json()).toEqual({ _tag: tag, hint });
      const mcp = await client.callTool({ name: tool, arguments: input });
      expect(mcp).toMatchObject({
        isError: true,
        content: [{ type: "text", text: expect.stringContaining(hint) }],
      });
    }
  }));
