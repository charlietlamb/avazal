import { expect, test } from "bun:test";
import { HttpApp, HttpServerResponse } from "@effect/platform";
import { RouteNotFound } from "@effect/platform/HttpServerError";
import { HttpServerRequest } from "@effect/platform/HttpServerRequest";
import { Effect, Logger } from "effect";
import { errorEnvelope } from "../src/http/error-envelope";

const TRACE_ID = /^[0-9a-f]{32}$/;

const serve = (app: HttpApp.Default<unknown>) =>
  HttpApp.toWebHandler(errorEnvelope(app))(
    new Request("http://127.0.0.1/v1/mail/threads")
  );

test("a defect becomes a JSON 500 carrying the trace id from the header", async () => {
  const response = await serve(Effect.die(new Error("boom")));
  const body = await response.json();
  const traceId = response.headers.get("x-trace-id");
  expect(response.status).toBe(500);
  expect(traceId).toMatch(TRACE_ID);
  expect(body).toEqual({
    _tag: "ServerError",
    message: "Something went wrong on our side",
    traceId,
  });
});

test("an unhandled failure is a JSON 500 too, not an empty body", async () => {
  const response = await serve(Effect.fail("unexpected"));
  expect(response.status).toBe(500);
  expect((await response.json())._tag).toBe("ServerError");
});

test("respondable failures keep their own status", async () => {
  const response = await serve(
    Effect.flatMap(
      HttpServerRequest,
      (request) => new RouteNotFound({ request })
    )
  );
  expect(response.status).toBe(404);
  expect(response.headers.get("x-trace-id")).toMatch(TRACE_ID);
});

test("successful responses carry the trace id header", async () => {
  const response = await serve(HttpServerResponse.text("ok"));
  expect(response.status).toBe(200);
  expect(await response.text()).toBe("ok");
  expect(response.headers.get("x-trace-id")).toMatch(TRACE_ID);
});

test("a 500 logs the request path without its query values", async () => {
  const lines: string[] = [];
  const capture = Logger.replace(
    Logger.defaultLogger,
    Logger.map(Logger.logfmtLogger, (line) => {
      lines.push(line);
    })
  );
  await HttpApp.toWebHandler(
    errorEnvelope(Effect.die(new Error("boom"))).pipe(Effect.provide(capture))
  )(new Request("http://127.0.0.1/v1/mail/search?q=canary-secret-term&page=2"));
  const logged = lines.join("\n");
  expect(logged).not.toContain("canary-secret-term");
  expect(logged).toContain("/v1/mail/search?q=[redacted]&page=[redacted]");
});
