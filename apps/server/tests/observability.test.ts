import { afterAll, describe, expect, test } from "bun:test";
import { ConfigProvider, Effect } from "effect";
import { ObservabilityLive } from "../src/observability/observability";
import {
  RouteTally,
  RouteTallyLive,
  summarizeRoutes,
} from "../src/observability/route-tally";

interface Received {
  readonly authorization: string | null;
  readonly body: string;
  readonly dataset: string | null;
  readonly path: string;
}

const received: Received[] = [];
const axiom = Bun.serve({
  port: 0,
  fetch: async (request) => {
    received.push({
      path: new URL(request.url).pathname,
      authorization: request.headers.get("authorization"),
      dataset: request.headers.get("x-axiom-dataset"),
      body: new TextDecoder().decode(await request.arrayBuffer()),
    });
    return new Response(null, { status: 200 });
  },
});
afterAll(() => axiom.stop(true));

const configFor = (env: Record<string, string>) =>
  ConfigProvider.fromMap(
    new Map(
      Object.entries({
        AXIOM_TOKEN: "xaat-test",
        AXIOM_URL: `http://127.0.0.1:${axiom.port}`,
        BUILD_REVISION: "rev-1",
        ...env,
      })
    )
  );
const config = configFor({ NODE_ENV: "production" });

const at = (path: string) => received.filter((entry) => entry.path === path);

const exportedBody = async (
  program: Effect.Effect<unknown, unknown>,
  env: Record<string, string> = { NODE_ENV: "production" }
) => {
  received.length = 0;
  await Effect.runPromise(
    program.pipe(
      Effect.ignore,
      Effect.provide(ObservabilityLive),
      Effect.withConfigProvider(configFor(env))
    )
  );
  return received;
};

describe("quiet spans", () => {
  test("fast successful keyring and sealed-table spans are not exported", async () => {
    const sent = await exportedBody(
      Effect.void.pipe(
        Effect.withSpan("Keyring.forScope"),
        Effect.zipRight(Effect.withSpan(Effect.void, "SealedTables.open")),
        Effect.withSpan("mail.sync")
      )
    );
    const body = sent.map((entry) => entry.body).join("");
    expect(body).toContain("mail.sync");
    expect(body).not.toContain("Keyring.forScope");
    expect(body).not.toContain("SealedTables.open");
  });

  test("failed or slow quiet spans are still exported", async () => {
    const sent = await exportedBody(
      Effect.all(
        [
          Effect.fail(new Error("kms down")).pipe(
            Effect.withSpan("Keyring.forScope")
          ),
          Effect.sleep("120 millis").pipe(Effect.withSpan("SealedTables.open")),
        ],
        { mode: "either" }
      )
    );
    const body = sent.map((entry) => entry.body).join("");
    expect(body).toContain("Keyring.forScope");
    expect(body).toContain("SealedTables.open");
  });
});

describe("Axiom datasets", () => {
  test("development exports to dev datasets by default", async () => {
    const sent = await exportedBody(
      Effect.logInfo("dev line").pipe(Effect.withSpan("dev.span")),
      {}
    );
    expect(sent.map((entry) => entry.dataset).sort()).toEqual([
      "avazal-dev-logs",
      "avazal-dev-traces",
    ]);
  });

  test("explicit dataset names win", async () => {
    const sent = await exportedBody(
      Effect.logInfo("named").pipe(Effect.withSpan("named.span")),
      { AXIOM_TRACES_DATASET: "t-custom", AXIOM_LOGS_DATASET: "l-custom" }
    );
    expect(sent.map((entry) => entry.dataset).sort()).toEqual([
      "l-custom",
      "t-custom",
    ]);
  });
});

describe("ObservabilityLive with AXIOM_TOKEN", () => {
  test("exports redacted traces and logs without managing datasets", async () => {
    received.length = 0;
    await Effect.runPromise(
      Effect.fail(new Error("canary-error-message")).pipe(
        Effect.tapError(() => Effect.logError("send failed")),
        Effect.annotateLogs({ subject: "canary-subject", messageId: "m_1" }),
        Effect.withSpan("mail.send", {
          attributes: {
            "url.full": "https://gmail.test/v1?q=canary-query",
            token: "canary-token",
            accountId: "a_1",
          },
        }),
        Effect.ignore,
        Effect.provide(ObservabilityLive),
        Effect.withConfigProvider(config)
      )
    );

    expect(at("/v2/datasets")).toEqual([]);
    const [traces] = at("/v1/traces");
    const [logs] = at("/v1/logs");
    expect(traces?.dataset).toBe("avazal-prod-traces");
    expect(logs?.dataset).toBe("avazal-prod-logs");
    for (const entry of received) {
      expect(entry.authorization).toBe("Bearer xaat-test");
      expect(entry.body).not.toContain("canary");
    }
    expect(traces?.body).toContain("mail.send");
    expect(traces?.body).toContain("a_1");
    expect(traces?.body).toContain("rev-1");
    expect(logs?.body).toContain("send failed");
    expect(logs?.body).toContain("m_1");
  });
});

test("exports route stats as compact JSON without request data", async () => {
  const sent = await exportedBody(
    Effect.gen(function* () {
      const tally = yield* RouteTally;
      yield* Effect.promise(() =>
        tally.measure(
          async () => new Response(null, { status: 401 }),
          () => new Response(null, { status: 500 })
        )(
          new Request(
            "http://localhost/v1/documents/synthetic-path?synthetic-query"
          )
        )
      );
      const { routeStats } = summarizeRoutes(yield* tally.drain);
      yield* Effect.logInfo("runtime stats").pipe(
        Effect.annotateLogs({ routeStatsJson: JSON.stringify(routeStats) })
      );
    }).pipe(Effect.provide(RouteTallyLive))
  );

  const body = sent.map((entry) => entry.body).join("");
  expect(body).toContain("routeStatsJson");
  expect(body).toContain(
    '"route":"GET /v1/documents/:id","requests":1,"responses":1,"statuses":[[401,1]]'
  );
  expect(body).not.toContain("synthetic-");
});
