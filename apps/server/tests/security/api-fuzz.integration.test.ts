import { expect } from "bun:test";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { FUZZ_SEED } from "@avazal/slack/testing/fuzz/delivery-arbitraries";
import { it } from "@avazal/testing/effect-test";
import { HttpApi } from "@effect/platform";
import { Effect, Option, SchemaAST } from "effect";
import fc from "fast-check";
import { makeFetch } from "../../src/app";
import { ChatApiHarness, signedIn } from "../chat/chat-read-harness";
import { API_ORIGIN } from "../worker/worker-harness";

interface Route {
  readonly bodyKeys: readonly string[];
  readonly method: string;
  readonly name: string;
  readonly path: string;
  readonly queryKeys: readonly string[];
}

const keysOf = (ast: SchemaAST.AST): readonly string[] =>
  SchemaAST.isTypeLiteral(ast) || SchemaAST.isTransformation(ast)
    ? SchemaAST.getPropertySignatures(ast).flatMap((property) =>
        typeof property.name === "string" ? [property.name] : []
      )
    : [];

const routes = () => {
  const found: Route[] = [];
  HttpApi.reflect(AvazalApi, {
    onGroup: () => undefined,
    onEndpoint: ({ group, endpoint, payloads }) => {
      found.push({
        name: `${group.identifier}.${endpoint.name}`,
        method: endpoint.method,
        path: endpoint.path,
        queryKeys: Option.match(endpoint.urlParamsSchema, {
          onNone: () => [],
          onSome: (schema) => keysOf(schema.ast),
        }),
        bodyKeys: [...payloads.values()].flatMap(({ ast }) => keysOf(ast)),
      });
    },
  });
  return found;
};

const weirdId = fc.oneof(
  fc.constantFrom(
    "",
    "%",
    "%00",
    "..",
    "../../etc/passwd",
    "00000000-0000-0000-0000-000000000000",
    "a".repeat(5000),
    "‮مرحبا",
    "👩‍👩‍👧‍👦",
    "​",
    "-1",
    "1e999",
    "NaN",
    "99999999999999999999",
    "null",
    "[]",
    "__proto__"
  ),
  fc.string({ unit: "grapheme", maxLength: 40 })
);

const weirdJson: fc.Arbitrary<unknown> = fc.oneof(
  weirdId,
  fc.constantFrom(null, -1, 1e308, true, [], {}, [{}]),
  fc.jsonValue({ maxDepth: 2 })
);

const SLOTS = 8;

const requestFor = (route: Route) =>
  fc
    .record({
      params: fc.array(weirdId, { minLength: SLOTS, maxLength: SLOTS }),
      query: fc.array(weirdId, { minLength: SLOTS, maxLength: SLOTS }),
      body: fc.oneof(
        fc
          .array(weirdJson, {
            minLength: route.bodyKeys.length,
            maxLength: route.bodyKeys.length,
          })
          .map((values) =>
            JSON.stringify(
              Object.fromEntries(
                route.bodyKeys.map((key, index) => [key, values[index]])
              )
            )
          ),
        fc.string({ unit: "binary", maxLength: 200 }),
        weirdJson.map((value) => JSON.stringify(value).slice(0, -1))
      ),
    })
    .map(({ params, query, body }) => {
      let slot = 0;
      const path = route.path.replace(/:\w+\??|\*/g, () =>
        encodeURIComponent(params[slot++ % SLOTS] ?? "")
      );
      const search = new URLSearchParams(
        route.queryKeys.map((key, index) => [key, query[index % SLOTS] ?? ""])
      ).toString();
      return {
        url: `${API_ORIGIN}${path}${search === "" ? "" : `?${search}`}`,
        body: route.method === "GET" ? null : body,
      };
    });

it.live(ChatApiHarness, 120_000)("api route fuzzing", (it) => {
  it.effect("invalid ids, queries and bodies never fail or hang a route", () =>
    Effect.gen(function* () {
      const { session } = yield* signedIn("api-fuzz");
      const fetch = yield* makeFetch;
      const failures: string[] = [];
      for (const route of routes()) {
        const samples = fc.sample(requestFor(route), {
          seed: FUZZ_SEED,
          numRuns: 6,
        });
        for (const sample of samples) {
          const status = yield* Effect.promise(async () => {
            const response = await fetch(
              new Request(sample.url, {
                method: route.method,
                headers: {
                  cookie: session.jar.header(),
                  "content-type": "application/json",
                  origin: API_ORIGIN,
                },
                body: sample.body,
              })
            );
            await response.body?.cancel();
            return response.status;
          }).pipe(Effect.timeout("10 seconds"), Effect.option);
          if (Option.isNone(status) || status.value === 500) {
            failures.push(
              `${route.name} ${sample.url.slice(0, 160)} -> ${Option.getOrElse(status, () => "hung")}`
            );
          }
        }
      }
      expect(failures).toEqual([]);
    }).pipe(Effect.scoped)
  );
});
