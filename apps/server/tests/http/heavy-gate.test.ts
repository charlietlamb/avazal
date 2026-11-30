import { describe, expect, test } from "bun:test";
import { HttpApp, HttpServerResponse } from "@effect/platform";
import { Deferred, type Duration, Effect } from "effect";
import {
  DIRECTORY_READS,
  HEAVY_READS,
  makeHeavyGate,
} from "../../src/http/heavy-gate";

const SIDEBAR = "http://localhost/v1/chat/sidebar?workspaceId=chws_1";
const PAGES = "http://localhost/v1/chat/workspaces/chws_1/pages";
const PEOPLE = "http://localhost/v1/chat/workspaces/chws_1/members?limit=1000";
const USERGROUPS = "http://localhost/v1/chat/workspaces/chws_1/usergroups";
const ROSTER = "http://localhost/v1/chat/conversations/chcv_1/members";
const PROFILE = "http://localhost/v1/chat/workspaces/chws_1/members/U0MAYA";

const gated = (wait: Duration.DurationInput) =>
  Effect.gen(function* () {
    const release = yield* Deferred.make<void>();
    const gate = yield* makeHeavyGate(
      [HEAVY_READS, DIRECTORY_READS].map((options) => ({
        ...options,
        running: 1,
        queued: 1,
        wait,
        retryAfterSeconds: 3,
      }))
    );
    const handler = HttpApp.toWebHandler(
      gate(
        Effect.zipRight(
          Deferred.await(release),
          HttpServerResponse.text("done")
        )
      )
    );
    return { handler, release: Deferred.succeed(release, undefined) };
  });

describe("heavy gate", () => {
  test("queues past the running limit and sheds past the queue with Retry-After", async () => {
    const { handler, release } = await Effect.runPromise(gated("10 seconds"));
    const running = handler(new Request(SIDEBAR));
    const queued = handler(new Request(PAGES, { method: "POST" }));
    const shed = await handler(new Request(SIDEBAR));
    expect(shed.status).toBe(503);
    expect(shed.headers.get("retry-after")).toBe("3");
    expect(await shed.json()).toEqual({ error: "Server busy" });
    await Effect.runPromise(release);
    expect((await running).status).toBe(200);
    expect((await queued).status).toBe(200);
  });

  test("a queued request gives up with 503 once the wait runs out", async () => {
    const { handler, release } = await Effect.runPromise(gated("20 millis"));
    const running = handler(new Request(SIDEBAR));
    const timedOut = await handler(new Request(SIDEBAR));
    expect(timedOut.status).toBe(503);
    await Effect.runPromise(release);
    expect((await running).status).toBe(200);
    expect((await handler(new Request(SIDEBAR))).status).toBe(200);
  });

  test("other routes pass a full gate", async () => {
    const { handler, release } = await Effect.runPromise(gated("10 seconds"));
    const heavy = [
      handler(new Request(SIDEBAR)),
      handler(new Request(SIDEBAR)),
    ];
    const other = handler(new Request("http://localhost/v1/chat/workspaces"));
    expect((await handler(new Request(SIDEBAR))).status).toBe(503);
    await Effect.runPromise(release);
    const statuses = await Promise.all([...heavy, other]);
    expect(statuses.map((response) => response.status)).toEqual([
      200, 200, 200,
    ]);
  });

  test("directory reads share their own gate, apart from heavy reads and single profiles", async () => {
    const { handler, release } = await Effect.runPromise(gated("10 seconds"));
    const admitted = [
      handler(new Request(SIDEBAR)),
      handler(new Request(PEOPLE)),
      handler(new Request(USERGROUPS)),
      handler(new Request(PROFILE)),
    ];
    expect((await handler(new Request(ROSTER))).status).toBe(503);
    await Effect.runPromise(release);
    const statuses = await Promise.all(admitted);
    expect(statuses.map((response) => response.status)).toEqual([
      200, 200, 200, 200,
    ]);
  });
});
