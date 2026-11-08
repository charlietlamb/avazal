import { expect, test } from "bun:test";
import { FetchHttpClient } from "@effect/platform";
import {
  Duration,
  Effect,
  Fiber,
  Layer,
  Logger,
  Option,
  Redacted,
  TestClock,
  TestContext,
} from "effect";
import { WebRisk } from "../src/ports/web-risk";
import { GoogleWebRiskLive } from "../src/services/web-risk/google-web-risk";
import { WebRiskConfig } from "../src/services/web-risk/web-risk-config";

const DRAFT_LINK = "https://canary-draft-link.test/private";

const fakeFetch = (respond: () => Promise<Response>) => {
  const requested: string[] = [];
  const layer = Layer.succeed(FetchHttpClient.Fetch, ((
    input: RequestInfo | URL
  ) => {
    requested.push(String(input));
    return respond();
  }) as typeof fetch);
  return { requested, layer };
};

const webRisk = (
  fetchLayer: Layer.Layer<FetchHttpClient.Fetch>,
  apiKey = Option.some(Redacted.make("test-key"))
) =>
  GoogleWebRiskLive.pipe(
    Layer.provide(
      Layer.succeed(WebRiskConfig, {
        apiUrl: "http://web-risk.test",
        apiKey,
        timeout: Duration.seconds(3),
      })
    ),
    Layer.provide(FetchHttpClient.layer),
    Layer.provide(fetchLayer)
  );

const unsafe = (urls: readonly string[]) =>
  Effect.flatMap(WebRisk, (service) => service.unsafe(urls));

const capturing = () => {
  const lines: string[] = [];
  const logger = Logger.replace(
    Logger.defaultLogger,
    Logger.map(Logger.logfmtLogger, (line) => {
      lines.push(line);
    })
  );
  return { lines, logger };
};

const threat = (expireTime: string) =>
  Response.json({
    threat: { threatTypes: ["MALWARE"], expireTime },
  });

test("without an API key Web Risk checks nothing and flags nothing", async () => {
  const { requested, layer } = fakeFetch(() =>
    Promise.resolve(Response.json({}))
  );
  const found = await Effect.runPromise(
    unsafe(["https://bit.ly/x", "http://malware.testing.google.test/"]).pipe(
      Effect.provide(webRisk(layer, Option.none()))
    )
  );
  expect(found).toEqual([]);
  expect(requested).toEqual([]);
});

test("a rate-limited lookup is logged without the link and is not cached as safe", async () => {
  const { requested, layer } = fakeFetch(() =>
    Promise.resolve(
      Response.json(
        { error: { code: 429, message: "Quota exceeded" } },
        { status: 429 }
      )
    )
  );
  const { lines, logger } = capturing();
  const found = await Effect.runPromise(
    Effect.zip(unsafe([DRAFT_LINK]), unsafe([DRAFT_LINK])).pipe(
      Effect.provide(webRisk(layer)),
      Effect.provide(logger)
    )
  );
  const logged = lines.join("\n");

  expect(found).toEqual([[], []]);
  expect(requested).toHaveLength(2);
  expect(logged).toContain('message="Web Risk lookup failed"');
  expect(logged).toContain("failure=ResponseError");
  expect(logged).not.toContain("canary-draft-link");
});

test("a safe link is looked up once and again after five minutes", async () => {
  const { requested, layer } = fakeFetch(() =>
    Promise.resolve(Response.json({}))
  );
  const found = await Effect.runPromise(
    Effect.gen(function* () {
      const first = yield* Effect.all(
        [unsafe([DRAFT_LINK]), unsafe([DRAFT_LINK])],
        { concurrency: "unbounded" }
      );
      yield* TestClock.adjust(Duration.minutes(4));
      const cached = yield* unsafe([DRAFT_LINK]);
      const afterCached = requested.length;
      yield* TestClock.adjust(Duration.minutes(2));
      const refreshed = yield* unsafe([DRAFT_LINK]);
      return { first, cached, afterCached, refreshed };
    }).pipe(
      Effect.provide(webRisk(layer)),
      Effect.provide(TestContext.TestContext)
    )
  );

  expect(found.first).toEqual([[], []]);
  expect(found.cached).toEqual([]);
  expect(found.afterCached).toBe(1);
  expect(found.refreshed).toEqual([]);
  expect(requested).toHaveLength(2);
});

test("an unsafe link stays flagged until its threat expires", async () => {
  const { requested, layer } = fakeFetch(() =>
    Promise.resolve(threat(new Date(60_000).toISOString()))
  );
  const found = await Effect.runPromise(
    Effect.gen(function* () {
      const first = yield* unsafe([DRAFT_LINK, "https://fine.test"]);
      const cached = yield* unsafe([DRAFT_LINK]);
      const afterCached = requested.length;
      yield* TestClock.adjust(Duration.minutes(2));
      yield* unsafe([DRAFT_LINK]);
      return { first, cached, afterCached };
    }).pipe(
      Effect.provide(webRisk(layer)),
      Effect.provide(TestContext.TestContext)
    )
  );

  expect(found.first).toEqual([DRAFT_LINK, "https://fine.test"]);
  expect(found.cached).toEqual([DRAFT_LINK]);
  expect(found.afterCached).toBe(2);
  expect(requested).toHaveLength(3);
});

test("a lookup that never answers gives up after the timeout and flags nothing", async () => {
  const { layer } = fakeFetch(() => new Promise<Response>(() => undefined));
  const { lines, logger } = capturing();
  const found = await Effect.runPromise(
    Effect.gen(function* () {
      const pending = yield* Effect.fork(unsafe([DRAFT_LINK]));
      yield* TestClock.adjust(Duration.seconds(3));
      return yield* Fiber.join(pending);
    }).pipe(
      Effect.provide(webRisk(layer)),
      Effect.provide(TestContext.TestContext),
      Effect.provide(logger)
    )
  );

  expect(found).toEqual([]);
  expect(lines.join("\n")).toContain("failure=TimeoutException");
});
