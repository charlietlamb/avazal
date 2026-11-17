import { afterAll, describe, expect, test } from "bun:test";
import { ConfigProvider, Effect } from "effect";
import { ObservabilityLive } from "../src/observability/observability";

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

const config = ConfigProvider.fromMap(
  new Map([
    ["AXIOM_TOKEN", "xaat-test"],
    ["AXIOM_URL", `http://127.0.0.1:${axiom.port}`],
    ["BUILD_REVISION", "rev-1"],
  ])
);

const at = (path: string) => received.filter((entry) => entry.path === path);

describe("ObservabilityLive with AXIOM_TOKEN", () => {
  test("creates both datasets, then exports redacted traces and logs", async () => {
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

    expect(
      at("/v2/datasets")
        .map((entry) => entry.body)
        .sort()
    ).toEqual([
      JSON.stringify({ name: "avazal-prod-logs", kind: "axiom:events:v1" }),
      JSON.stringify({ name: "avazal-prod-traces", kind: "axiom:events:v1" }),
    ]);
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
