import { expect, test } from "bun:test";
import { AutumnConfig } from "@avazal/billing/services/autumn-config";
import {
  HttpClient,
  type HttpClientRequest,
  HttpClientResponse,
} from "@effect/platform";
import { Effect, Layer, Option, Redacted } from "effect";
import {
  UserEntityAutumn,
  UserEntityAutumnLive,
} from "../../src/billing/user-entities-autumn";

const fixture = (
  reply: (request: HttpClientRequest.HttpClientRequest) => Response
) => {
  const requests: HttpClientRequest.HttpClientRequest[] = [];
  const client = HttpClient.make((request) => {
    requests.push(request);
    return Effect.succeed(HttpClientResponse.fromWeb(request, reply(request)));
  });
  const layer = UserEntityAutumnLive.pipe(
    Layer.provide(
      Layer.mergeAll(
        Layer.succeed(HttpClient.HttpClient, client),
        Layer.succeed(AutumnConfig, {
          apiUrl: "https://autumn.test",
          secretKey: Option.some(Redacted.make("test-only")),
        })
      )
    )
  );
  const run = <A, E>(
    f: (service: typeof UserEntityAutumn.Service) => Effect.Effect<A, E>
  ) =>
    Effect.runPromise(
      Effect.flatMap(UserEntityAutumn, f).pipe(Effect.provide(layer))
    );
  return { requests, run };
};

test("legacy REST lookup preserves existing entity regardless of its feature", async () => {
  const f = fixture(() => Response.json({ id: "u/1", feature_id: "seats" }));
  expect(await f.run((api) => api.exists("org/1", "u/1"))).toBe(true);
  expect(f.requests.map((r) => [r.method, r.url])).toEqual([
    ["GET", "https://autumn.test/v1/customers/org%2F1/entities/u%2F1"],
  ]);
  expect(f.requests[0]?.headers["x-api-version"]).toBeUndefined();
});

test("only an explicit entity_not_found 404 is missing", async () => {
  const f = fixture(() =>
    Response.json({ code: "entity_not_found" }, { status: 404 })
  );
  expect(await f.run((api) => api.exists("org_1", "new"))).toBe(false);
});

test.each([
  [404, { code: "customer_not_found" }],
  [404, {}],
  [401, { code: "unauthorized" }],
  [429, { code: "rate_limited" }],
  [500, { code: "internal_error" }],
  [200, {}],
  [200, { id: "wrong", feature_id: "users" }],
])("lookup rejects HTTP/schema errors (%s)", async (status, body) => {
  const f = fixture(() => Response.json(body, { status }));
  expect(
    await f.run((api) => Effect.flip(api.exists("org_1", "new")))
  ).toMatchObject({ _tag: "UserEntitiesFailed" });
  expect(f.requests).toHaveLength(1);
});

test("create uses documented legacy REST path and only the entity identity, name and feature payload", async () => {
  const f = fixture(() => Response.json({ id: "new", feature_id: "users" }));
  await f.run((api) =>
    api.create("org_1", { id: "new", name: "New User" }, "users")
  );
  expect(f.requests.map((r) => [r.method, r.url])).toEqual([
    ["POST", "https://autumn.test/v1/customers/org_1/entities"],
  ]);
  const body = f.requests[0]?.body;
  expect(body?._tag).toBe("Uint8Array");
  if (body?._tag === "Uint8Array") {
    expect(JSON.parse(new TextDecoder().decode(body.body))).toEqual({
      id: "new",
      name: "New User",
      feature_id: "users",
    });
  }
});

test.each([
  "boolean",
  "single_use",
  "credit_system",
])("rejects %s features", async (type) => {
  const f = fixture(() =>
    Response.json({ id: "users", type, consumable: false })
  );
  expect(
    await f.run((api) => Effect.flip(api.validateFeature("users")))
  ).toMatchObject({ _tag: "UserEntitiesFailed" });
});

test("accepts only an unpriced non-consumable entity feature", async () => {
  const f = fixture((request) =>
    Response.json(
      request.url.endsWith("plans.list")
        ? {
            list: [
              { id: "free", items: [{ feature_id: "users", price: null }] },
            ],
          }
        : { id: "users", type: "metered", consumable: false }
    )
  );
  await f.run((api) => api.validateFeature("users"));
  expect(f.requests[0]?.url).toBe("https://autumn.test/v1/features.get");
});

test("creation failures are not retried or reported as success", async () => {
  const f = fixture(() => Response.json({ code: "conflict" }, { status: 409 }));
  expect(
    await f.run((api) =>
      Effect.flip(api.create("org_1", { id: "new", name: "New" }, "users"))
    )
  ).toMatchObject({ _tag: "UserEntitiesFailed" });
  expect(f.requests).toHaveLength(1);
});

test.each([
  {},
  { amount: 0 },
  { amount: 10 },
  { tiers: [{ amount: 10 }] },
])("rejects any priced entity plan item, even zero-price configurations", async (price) => {
  const f = fixture((request) =>
    Response.json(
      request.url.endsWith("plans.list")
        ? { list: [{ id: "priced", items: [{ feature_id: "users", price }] }] }
        : { id: "users", type: "metered", consumable: false }
    )
  );
  expect(
    await f.run((api) => Effect.flip(api.validateFeature("users")))
  ).toMatchObject({ _tag: "UserEntitiesFailed" });
  expect(f.requests.map((r) => r.method)).toEqual(["POST", "POST"]);
  const body = f.requests[1]?.body;
  if (body?._tag === "Uint8Array") {
    expect(JSON.parse(new TextDecoder().decode(body.body))).toEqual({
      include_archived: true,
      all_versions: true,
    });
  }
});

test("consumable metered features fail before inspecting plans", async () => {
  const f = fixture(() =>
    Response.json({ id: "users", type: "metered", consumable: true })
  );
  expect(
    await f.run((api) => Effect.flip(api.validateFeature("users")))
  ).toMatchObject({ _tag: "UserEntitiesFailed" });
  expect(f.requests).toHaveLength(1);
});

test("malformed plan catalog fails closed", async () => {
  const f = fixture((request) =>
    Response.json(
      request.url.endsWith("plans.list")
        ? { list: [{ id: "unknown", items: [{ feature_id: "users" }] }] }
        : { id: "users", type: "metered", consumable: false }
    )
  );
  expect(
    await f.run((api) => Effect.flip(api.validateFeature("users")))
  ).toMatchObject({ _tag: "UserEntitiesFailed" });
});
