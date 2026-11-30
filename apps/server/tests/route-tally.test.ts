import { expect, test } from "bun:test";
import { Effect } from "effect";
import {
  busiestRoutes,
  RouteTally,
  RouteTallyLive,
  routeOf,
} from "../src/observability/route-tally";

test("collapses ids so one route counts once", () => {
  expect(
    routeOf("GET", "/v1/chat/workspaces/chws_mrgvvzka0fbtx4fn87jr/pages")
  ).toBe("GET /v1/chat/workspaces/:id/pages");
  expect(routeOf("GET", "/v1/chat/files/F0CC95CR2SG/comments")).toBe(
    "GET /v1/chat/files/:id/comments"
  );
  expect(routeOf("POST", "/v1/mail/threads/12345")).toBe(
    "POST /v1/mail/threads/:id"
  );
  expect(routeOf("GET", "/v1/chat/sidebar")).toBe("GET /v1/chat/sidebar");
});

test("drains counts and lists the busiest routes first", () => {
  const drained = Effect.runSync(
    Effect.gen(function* () {
      const tally = yield* RouteTally;
      for (const url of [
        "http://localhost/v1/chat/sidebar",
        "http://localhost/v1/chat/sidebar?workspaceId=chws_1",
        "http://localhost/healthz",
      ]) {
        tally.record(new Request(url));
      }
      const first = yield* tally.drain;
      const second = yield* tally.drain;
      return { first, second };
    }).pipe(Effect.provide(RouteTallyLive))
  );
  expect(busiestRoutes(drained.first, 8)).toBe(
    "GET /v1/chat/sidebar=2, GET /healthz=1"
  );
  expect(drained.second.size).toBe(0);
});
