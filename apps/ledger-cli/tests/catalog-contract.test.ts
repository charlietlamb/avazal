import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { parseCatalogArgs } from "@avazal/agent-api/cli-args";
import { publicOperations } from "@avazal/ledger/api/catalog";
import {
  LEDGER_CLI_NAME,
  LEDGER_KEY_ENV,
  LEDGER_URL_ENV,
} from "@avazal/ledger/api/endpoints";
import { Effect, Either, Option } from "effect";
import { callOperation } from "../src/client";
import { ledgerOperations } from "../src/operations";

const sampleOf = (schema: unknown): unknown => {
  const node = (schema ?? {}) as Record<string, unknown>;
  if ("const" in node) {
    return node.const;
  }
  if (Array.isArray(node.enum)) {
    return node.enum[0];
  }
  if (Array.isArray(node.anyOf)) {
    return sampleOf(node.anyOf[0]);
  }
  switch (node.type) {
    case "string":
      return "x";
    case "number":
    case "integer":
      return 1;
    case "boolean":
      return true;
    case "array":
      return [];
    case "object":
      return requiredInput(node);
    default:
      return null;
  }
};

const requiredInput = (schema: Record<string, unknown>) => {
  const properties = (schema.properties ?? {}) as Record<string, unknown>;
  const required = (schema.required ?? []) as readonly string[];
  return Object.fromEntries(
    required.map((name) => [name, sampleOf(properties[name])])
  );
};

const sent: { body: unknown; headers: Headers; url: string }[] = [];
const realFetch = globalThis.fetch;

beforeEach(() => {
  sent.length = 0;
  process.env[LEDGER_KEY_ENV] = "avl_test";
  process.env[LEDGER_URL_ENV] = "https://ledger.test";
  globalThis.fetch = ((input: URL, init: RequestInit) => {
    sent.push({
      body: JSON.parse(String(init.body)),
      headers: new Headers(init.headers),
      url: String(input),
    });
    return Promise.resolve(new Response('{"ok":true}'));
  }) as unknown as typeof fetch;
});

afterEach(() => {
  globalThis.fetch = realFetch;
  Reflect.deleteProperty(process.env, LEDGER_KEY_ENV);
  Reflect.deleteProperty(process.env, LEDGER_URL_ENV);
});

describe("ledger cli contract", () => {
  test("the catalog is not empty", () => {
    expect(publicOperations().length).toBeGreaterThan(0);
  });

  for (const operation of publicOperations()) {
    const key = ledgerOperations.keyOf(operation);

    describe(key, () => {
      test("resolves by dotted and tool name and lists in the table", () => {
        expect(ledgerOperations.find(key)).toEqual(Option.some(operation));
        expect(ledgerOperations.find(operation.name)).toEqual(
          Option.some(operation)
        );
        expect(ledgerOperations.table()).toContain(operation.title);
      });

      test("describe is built from the catalog", () => {
        const text = ledgerOperations.describe(operation);
        expect(text).toContain(`POST ${operation.path}`);
        expect(text).toContain(operation.description);
        expect(text).toContain(
          JSON.stringify(
            { ...operation.inputSchema, $defs: undefined },
            null,
            2
          )
        );
      });

      test("a sample input reaches the catalog path unchanged", async () => {
        const sample = requiredInput(operation.inputSchema);
        const parsed = parseCatalogArgs(LEDGER_CLI_NAME, [
          key,
          JSON.stringify(sample),
        ]);
        expect(parsed).toEqual(
          Either.right({ _tag: "Call", operation: key, body: sample })
        );
        const properties = Object.keys(operation.inputSchema.properties ?? {});
        for (const name of Object.keys(sample as object)) {
          expect(properties).toContain(name);
        }
        await Effect.runPromise(callOperation(operation.path, sample as never));
        expect(sent).toHaveLength(1);
        expect(sent[0]?.url).toBe(`https://ledger.test${operation.path}`);
        expect(sent[0]?.body).toEqual(sample);
        expect(sent[0]?.headers.get("authorization")).toBe("Bearer avl_test");
      });
    });
  }
});
