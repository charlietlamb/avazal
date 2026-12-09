import { expect } from "bun:test";
import { AGENT_SCOPES } from "@avazal/schema/agents/agent-scopes";
import {
  agentOperations,
  publicOperations,
} from "@avazal/schema/public/catalog";
import { MCP_PATH } from "@avazal/schema/public/endpoints";
import { mcpTools } from "@avazal/schema/public/mcp-tool-schema";
import { signUp } from "@avazal/testing/auth-session";
import { it } from "@avazal/testing/effect-test";
import { Effect, Schema } from "effect";
import { makeFetch } from "../../src/app";
import { ApiHarness, apiClient } from "../api-client";
import { API_ORIGIN, authSession } from "../worker/worker-harness";

const decodeKey = Schema.decodeUnknownSync(
  Schema.Struct({ secret: Schema.String })
);

const decodeTools = Schema.decodeUnknownSync(
  Schema.Array(
    Schema.Struct({
      name: Schema.String,
      annotations: Schema.Struct({
        destructiveHint: Schema.Boolean,
        readOnlyHint: Schema.optional(Schema.Boolean),
      }),
    })
  )
);

const OPERATIONS = "?tools=operations";

const listTools = (
  email: string,
  scopes: readonly string[],
  toolset = OPERATIONS
) =>
  Effect.gen(function* () {
    const session = yield* authSession;
    yield* signUp(session, email);
    const call = yield* apiClient(session);
    const created = yield* call("/v1/agents/keys", {
      method: "POST",
      body: JSON.stringify({ name: "Fuzz agent", scopes }),
    });
    expect(created.status).toBe(201);
    const { secret } = decodeKey(created.body);
    const fetch = yield* makeFetch;
    const response = yield* Effect.promise(
      async () =>
        await fetch(
          new Request(`${API_ORIGIN}${MCP_PATH}${toolset}`, {
            method: "POST",
            headers: {
              accept: "application/json, text/event-stream",
              "content-type": "application/json",
              authorization: `Bearer ${secret}`,
            },
            body: JSON.stringify({
              jsonrpc: "2.0",
              id: 1,
              method: "tools/list",
            }),
          })
        )
    );
    const body: { result: { tools: unknown } } = JSON.parse(
      yield* Effect.promise(() => response.text())
    );
    return decodeTools(body.result.tools);
  });

it.live(ApiHarness, 90_000)("mcp askFirst hints", (it) => {
  it.effect(
    "AK-12: a workflow tool is destructive when any of its actions asks first or reaches outside, and read-only when all only read",
    () =>
      Effect.gen(function* () {
        const tools = yield* listTools(
          "ak12-workflow@fuzz.test",
          AGENT_SCOPES,
          ""
        );
        const hints = new Map(
          tools.map(({ name, annotations }) => [name, annotations])
        );
        const expected = mcpTools(AGENT_SCOPES);

        expect([...hints.keys()].toSorted()).toEqual(
          expected.map(({ name }) => name).toSorted()
        );
        for (const tool of expected) {
          const operations = tool.actions.map(({ operation }) => operation);
          expect(hints.get(tool.name)?.destructiveHint, tool.name).toBe(
            operations.some(
              ({ askFirst, askFirstWhen, risk }) =>
                askFirst || askFirstWhen !== null || risk === "outward"
            )
          );
          expect(hints.get(tool.name)?.readOnlyHint ?? false, tool.name).toBe(
            operations.every(({ risk }) => risk === "read")
          );
        }
      }).pipe(Effect.scoped)
  );

  it.effect(
    "AK-12: tools/list marks every askFirst op destructive and no read-only or in-app op",
    () =>
      Effect.gen(function* () {
        const tools = yield* listTools("ak12-all@fuzz.test", AGENT_SCOPES);
        const hints = new Map(
          tools.map(({ name, annotations }) => [name, annotations])
        );
        const askFirst = agentOperations().filter(({ askFirst: ask }) => ask);

        expect(askFirst.length).toBeGreaterThanOrEqual(4);
        expect(tools.map(({ name }) => name).toSorted()).toEqual(
          agentOperations()
            .map(({ name }) => name)
            .toSorted()
        );
        for (const operation of askFirst) {
          expect(hints.get(operation.name)?.destructiveHint).toBe(true);
        }
        for (const operation of agentOperations().filter(
          ({ askFirst: ask, risk }) => !ask && risk !== "outward"
        )) {
          expect(hints.get(operation.name)?.destructiveHint).toBe(false);
        }
        for (const operation of agentOperations().filter(
          ({ risk }) => risk === "outward"
        )) {
          expect(hints.get(operation.name)?.destructiveHint).toBe(true);
        }
      }).pipe(Effect.scoped)
  );

  it.effect(
    "AK-12: a key without automations:write sees none of the askFirst ops, so the hint cannot leak a tool the key lacks",
    () =>
      Effect.gen(function* () {
        const tools = yield* listTools("ak12-read@fuzz.test", [
          "automations:read",
        ]);
        const names = new Set(tools.map(({ name }) => name));
        const hidden = publicOperations().filter(
          ({ askFirst, scope }) => askFirst && scope === "automations:write"
        );

        expect(hidden.length).toBeGreaterThan(0);
        for (const { name } of hidden) {
          expect(names.has(name)).toBe(false);
        }
        expect(names.has("asks_list")).toBe(true);
        const scopeOf = new Map(
          publicOperations().map(({ name, scope }) => [name, scope])
        );
        expect(
          tools.filter(({ name }) => scopeOf.get(name) === "automations:write")
        ).toEqual([]);
      }).pipe(Effect.scoped)
  );
});
