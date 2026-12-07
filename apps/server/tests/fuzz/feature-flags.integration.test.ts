import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect, ManagedRuntime } from "effect";
import { apiWithoutWorker } from "../api-client";
import { memberWithKey, withholdAll } from "./api-support";

const FORGED_MESSAGE = "/chcv_forged/1.000100";
const FORGED_TRIGGER = "/v1/triggers/trg_forged";

const ASSISTANT_ROUTES = [
  { method: "GET", path: "/v1/assistant/owed", body: undefined },
  {
    method: "PATCH",
    path: `/v1/assistant/owed${FORGED_MESSAGE}`,
    body: { mark: "done" },
  },
  {
    method: "POST",
    path: `/v1/assistant/owed${FORGED_MESSAGE}/claim`,
    body: undefined,
  },
  { method: "GET", path: "/v1/assistant/tracking", body: undefined },
] as const;

const TRIGGER_ROUTES = [
  { method: "GET", path: "/v1/triggers", body: undefined },
  { method: "POST", path: "/v1/triggers", body: {} },
  { method: "PUT", path: FORGED_TRIGGER, body: {} },
  {
    method: "PUT",
    path: `${FORGED_TRIGGER}/enabled`,
    body: { enabled: false },
  },
  { method: "PUT", path: `${FORGED_TRIGGER}/agent`, body: {} },
  { method: "DELETE", path: FORGED_TRIGGER, body: undefined },
  { method: "POST", path: "/v1/triggers/matches", body: {} },
  { method: "POST", path: `${FORGED_TRIGGER}/misses`, body: {} },
  { method: "GET", path: "/v1/triggers/runs", body: undefined },
  { method: "GET", path: "/v1/triggers/skips", body: undefined },
  { method: "POST", path: `${FORGED_TRIGGER}/run`, body: undefined },
  {
    method: "POST",
    path: "/v1/triggers/runs/arun_forged/retry",
    body: undefined,
  },
] as const;

interface Route {
  readonly body: unknown;
  readonly method: string;
  readonly path: string;
}

type Call = Effect.Effect.Success<ReturnType<typeof memberWithKey>>["call"];

const callRoute = (call: Call, route: Route) =>
  call(route.path, {
    method: route.method,
    ...(route.body === undefined ? {} : { body: JSON.stringify(route.body) }),
  });

const refusal = (response: {
  status: number;
  body: { _tag?: string; feature?: string } | undefined;
}) => [response.status, response.body?._tag, response.body?.feature];

it.live(apiWithoutWorker(), 120_000)("feature flags over the api", (it) => {
  it.effect(
    "FF-01: triggers only, every Owed and tracking route is 403 FeatureOff and every trigger route is served",
    () =>
      Effect.gen(function* () {
        const { call, organizationId } = yield* memberWithKey("ff01-api");
        yield* withholdAll(organizationId, ["assistant"]);

        const refused = yield* Effect.forEach(ASSISTANT_ROUTES, (route) =>
          callRoute(call, route)
        );
        expect(refused.map(refusal)).toEqual(
          ASSISTANT_ROUTES.map(() => [403, "FeatureOff", "assistant"])
        );

        const served = yield* Effect.forEach(TRIGGER_ROUTES, (route) =>
          callRoute(call, route)
        );
        expect(served.map(({ body }) => body?._tag)).not.toContain(
          "FeatureOff"
        );
        expect(served.map(({ status }) => status)).not.toContain(403);
        expect((yield* call("/v1/triggers")).body).toEqual([]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "FF-02: assistant only, every trigger route is 403 FeatureOff and every Owed and tracking route is served",
    () =>
      Effect.gen(function* () {
        const { call, organizationId } = yield* memberWithKey("ff02-api");
        yield* withholdAll(organizationId, ["triggers"]);

        const refused = yield* Effect.forEach(TRIGGER_ROUTES, (route) =>
          callRoute(call, route)
        );
        expect(refused.map(refusal)).toEqual(
          TRIGGER_ROUTES.map(() => [403, "FeatureOff", "triggers"])
        );

        const owed = yield* call("/v1/assistant/owed");
        expect([owed.status, owed.body?._tag]).toEqual([200, undefined]);
        const tracking = yield* call("/v1/assistant/tracking");
        expect(tracking.status).toBe(200);
        const mark = yield* callRoute(call, ASSISTANT_ROUTES[1]);
        expect([mark.status, mark.body?._tag]).toEqual([404, "OwedNotFound"]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "FF-01/FF-02: neither feature on, both groups refuse and an unrelated route stays up",
    () =>
      Effect.gen(function* () {
        const { call, organizationId } = yield* memberWithKey("ff-neither-api");
        yield* withholdAll(organizationId, ["assistant", "triggers"]);

        const refused = yield* Effect.forEach(
          [...ASSISTANT_ROUTES, ...TRIGGER_ROUTES],
          (route) => callRoute(call, route)
        );

        expect(refused.map(({ status }) => status)).toEqual(
          [...ASSISTANT_ROUTES, ...TRIGGER_ROUTES].map(() => 403)
        );
        expect(
          new Set(refused.map(({ body }) => `${body?._tag}:${body?.feature}`))
        ).toEqual(new Set(["FeatureOff:assistant", "FeatureOff:triggers"]));
        expect((yield* call("/v1/features")).body).toMatchObject({
          assistant: false,
          triggers: false,
        });
        expect((yield* call("/v1/org/settings")).status).toBe(200);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "FF-01: the same routes are served with both features on, so the refusals above are not vacuous",
    () =>
      Effect.gen(function* () {
        const { call } = yield* memberWithKey("ff-control-api");

        expect((yield* call("/v1/assistant/owed")).status).toBe(200);
        expect((yield* call("/v1/assistant/tracking")).status).toBe(200);
        expect((yield* call("/v1/triggers")).status).toBe(200);
        expect((yield* call("/v1/triggers/runs")).status).toBe(200);
        const missing = yield* callRoute(call, TRIGGER_ROUTES[5]);
        expect([missing.status, missing.body?._tag]).toEqual([
          404,
          "TriggerNotFound",
        ]);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "PD-03: assistant turned off mid-session is 403 on the very next call, with the same session",
    () =>
      Effect.gen(function* () {
        const { call, organizationId } = yield* memberWithKey("pd03-api");

        const before = yield* Effect.forEach(
          ASSISTANT_ROUTES.slice(0, 1),
          (route) => callRoute(call, route)
        );
        expect(before.map(({ status }) => status)).toEqual([200]);

        yield* withholdAll(organizationId, ["assistant"]);

        const after = yield* Effect.forEach(ASSISTANT_ROUTES, (route) =>
          callRoute(call, route)
        );
        expect(after.map(refusal)).toEqual(
          ASSISTANT_ROUTES.map(() => [403, "FeatureOff", "assistant"])
        );
        expect((yield* call("/v1/triggers")).status).toBe(200);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "PD-03: assistant turned off mid-session refuses the public api and MCP callers too",
    () =>
      Effect.gen(function* () {
        const { key, organizationId } = yield* memberWithKey("pd03-public");

        expect((yield* key("/workspace/v1/asks.list", {})).status).toBe(200);
        yield* withholdAll(organizationId, ["assistant"]);

        const list = yield* key("/workspace/v1/asks.list", {});
        const mark = yield* key("/workspace/v1/asks.update", {
          id: "chcv_forged@1.000100",
          mark: "done",
        });
        const claim = yield* key("/workspace/v1/asks.update", {
          id: "chcv_forged@1.000100",
          claimed: true,
        });
        expect(
          [list, mark, claim].map(({ status, body }) => [status, body?._tag])
        ).toEqual([
          [403, "FeatureOff"],
          [403, "FeatureOff"],
          [403, "FeatureOff"],
        ]);
      }).pipe(Effect.scoped)
  );
});

describe("public triggers api with triggers off", () => {
  const runtime = ManagedRuntime.make(apiWithoutWorker());
  beforeAll(() => runtime.runtime(), 120_000);
  afterAll(() => runtime.dispose(), 120_000);

  test(
    "FF-02: assistant only, the public triggers api is 403 FeatureOff like the dashboard routes",
    () =>
      runtime.runPromise(
        Effect.gen(function* () {
          const { key, organizationId } = yield* memberWithKey("ff02-public");
          yield* withholdAll(organizationId, ["triggers"]);

          const list = yield* key("/workspace/v1/triggers.list", {});
          const get = yield* key("/workspace/v1/triggers.get", {
            id: "trg_forged",
          });

          expect(
            [list, get].map(({ status, body }) => [status, body?._tag])
          ).toEqual([
            [403, "FeatureOff"],
            [403, "FeatureOff"],
          ]);
        }).pipe(Effect.scoped)
      ),
    120_000
  );
});
