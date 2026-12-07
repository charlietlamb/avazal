import { describe, expect, test } from "bun:test";
import { HttpClient, HttpClientResponse } from "@effect/platform";
import { Effect, Layer, Logger, Option, Redacted } from "effect";
import { Billing } from "../src/ports/billing";
import { AutumnBillingLive } from "../src/services/autumn-billing";
import { AutumnConfig } from "../src/services/autumn-config";

const withAutumn = <A>(
  reply: (path: string, body: Record<string, string>) => Response,
  run: (billing: typeof Billing.Service) => Effect.Effect<A>
) => {
  const requests: { path: string; body: Record<string, string> }[] = [];
  const http = HttpClient.make((request) =>
    Effect.sync(() => {
      const body =
        request.body._tag === "Uint8Array"
          ? JSON.parse(new TextDecoder().decode(request.body.body))
          : {};
      const path = new URL(request.url).pathname;
      requests.push({ path, body });
      return HttpClientResponse.fromWeb(request, reply(path, body));
    })
  );
  return Effect.runPromise(
    Effect.flatMap(Billing, run).pipe(
      Effect.provide(
        AutumnBillingLive.pipe(
          Layer.provide(
            Layer.mergeAll(
              Layer.succeed(HttpClient.HttpClient, http),
              Layer.succeed(AutumnConfig, {
                apiUrl: "https://autumn.test",
                secretKey: Option.some(Redacted.make("am_sk_test")),
              })
            )
          )
        )
      )
    )
  ).then((result) => ({ requests, result }));
};

const user = { id: "org", entityId: "alice" };

describe("user entitlements", () => {
  test("an organization grant applies without looking up or provisioning entities", async () => {
    const { requests, result } = await withAutumn(
      () => Response.json({ allowed: true }),
      (billing) => billing.entitled(user, "assistant")
    );
    expect(result).toBe(true);
    expect(requests).toEqual([
      {
        path: "/v1/check",
        body: { customer_id: "org", feature_id: "assistant" },
      },
    ]);
  });

  test("adds a user grant without leaking it to another user, org, feature or org-only check", async () => {
    const { result, requests } = await withAutumn(
      (path, body) =>
        Response.json(
          path.startsWith("/v1/customers/")
            ? { id: path.split("/").at(-1) }
            : {
                allowed:
                  body.customer_id === "org" &&
                  body.entity_id === "alice" &&
                  body.feature_id === "assistant",
              }
        ),
      (billing) =>
        Effect.all([
          billing.entitled(user, "assistant"),
          billing.entitled({ id: "org", entityId: "bob" }, "assistant"),
          billing.entitled({ id: "other", entityId: "alice" }, "assistant"),
          billing.entitled(user, "gmail"),
          billing.entitled({ id: "org" }, "assistant"),
          billing.entitled(user, "assistant"),
        ])
    );
    expect(result).toEqual([true, false, false, false, false, true]);
    expect(
      requests.filter(
        ({ path, body }) =>
          path === "/v1/check" &&
          body.customer_id === "org" &&
          body.entity_id === "alice" &&
          body.feature_id === "assistant"
      )
    ).toHaveLength(1);
  });

  test("a missing entity falls back to organization access without creating it", async () => {
    const { requests, result } = await withAutumn(
      (path) =>
        path.startsWith("/v1/customers/")
          ? Response.json({ code: "entity_not_found" }, { status: 404 })
          : Response.json({ allowed: false }),
      (billing) => billing.entitled(user, "assistant")
    );
    expect(result).toBe(false);
    expect(requests.map(({ path }) => path)).toEqual([
      "/v1/check",
      "/v1/customers/org/entities/alice",
    ]);
  });

  test.each([
    500, 401,
  ])("an entity lookup failure (%s) cannot grant access", async (status) => {
    const { result } = await withAutumn(
      (path) =>
        path.startsWith("/v1/customers/")
          ? new Response("{}", { status })
          : Response.json({ allowed: false }),
      (billing) => billing.entitled(user, "assistant")
    );
    expect(result).toBe(false);
  });

  test("a malformed entity response cannot grant access", async () => {
    const { result } = await withAutumn(
      (path) =>
        Response.json(
          path.startsWith("/v1/customers/") ? {} : { allowed: false }
        ),
      (billing) => billing.entitled(user, "assistant")
    );
    expect(result).toBe(false);
  });

  test("an unexpected entity identity cannot grant access", async () => {
    const { result, requests } = await withAutumn(
      (path, body) =>
        Response.json(
          path.startsWith("/v1/customers/")
            ? { id: "bob" }
            : { allowed: body.entity_id !== undefined }
        ),
      (billing) => billing.entitled(user, "assistant")
    );
    expect(result).toBe(false);
    expect(requests).toHaveLength(2);
  });

  test("a rejected check logs the Autumn path, status and error code", async () => {
    const lines: string[] = [];
    const capture = Logger.map(Logger.logfmtLogger, (line) => {
      lines.push(line);
    });
    const { result } = await withAutumn(
      (path) =>
        path === "/v1/check"
          ? Response.json({ code: "feature_not_found" }, { status: 404 })
          : Response.json({ code: "entity_not_found" }, { status: 404 }),
      (billing) =>
        billing
          .entitled(user, "assistant")
          .pipe(Effect.provide(Logger.replace(Logger.defaultLogger, capture)))
    );
    expect(result).toBe(false);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("path=/v1/check");
    expect(lines[0]).toContain("status=404");
    expect(lines[0]).toContain("code=feature_not_found");
  });

  test("an existing entity without a grant keeps the organization's denied access", async () => {
    const { result } = await withAutumn(
      (path) =>
        Response.json(
          path.startsWith("/v1/customers/")
            ? { id: "alice" }
            : { allowed: false }
        ),
      (billing) => billing.entitled(user, "assistant")
    );
    expect(result).toBe(false);
  });
});
