import { createHmac } from "node:crypto";
import { ConfigProvider, Effect } from "effect";
import { makeLocalApp } from "../src/local-app";
import { scenarioWebhookSources } from "../src/scenario-webhook-config";
import { ORIGIN } from "./contract-server";

export const sourceId = "src_github";
const signingKey = Buffer.alloc(32, 17);
const configKey = "LEDGER_SCENARIO_WEBHOOK_SOURCES";
export const labSource = {
  sourceId,
  secret: `whsec_${signingKey.toString("base64")}`,
};

export const fixture = {
  type: "github.pr.opened",
  data: {
    id: "demo-pr-opened",
    subject: "github:pr:demo:42",
    title: "Démo pull request",
    occurredAt: "2026-01-01T00:00:00Z",
    actor: "github:user:demo",
    refs: [{ to: "linear:issue:demo-1", rel: "implements" }],
    metadata: { number: 42, labels: ["demo"] },
  },
};

export const signedRequest = (
  body: string,
  {
    pathSource = sourceId,
    messageId = "msg_demo",
    timestamp = Math.floor(Date.now() / 1000),
    headers,
  }: {
    pathSource?: string;
    messageId?: string;
    timestamp?: number;
    headers?: Record<string, string>;
  } = {}
) => {
  const signature = createHmac("sha256", signingKey)
    .update(`${messageId}.${timestamp}.${body}`)
    .digest("base64");
  return new Request(`${ORIGIN}/webhooks/in/${pathSource}`, {
    method: "POST",
    body,
    headers: {
      "content-type": "application/json",
      "webhook-id": messageId,
      "webhook-timestamp": String(timestamp),
      "webhook-signature": `v0,ignored v1,${signature}`,
      ...headers,
    },
  });
};

export const loadSources = (sources?: readonly unknown[]) =>
  scenarioWebhookSources.pipe(
    Effect.withConfigProvider(
      ConfigProvider.fromMap(
        new Map(
          sources === undefined ? [] : [[configKey, JSON.stringify(sources)]]
        )
      )
    )
  );

export const withScenarioApp = <E, A>(
  services: Parameters<typeof makeLocalApp<E>>[1],
  run: (fetch: (request: Request) => Promise<Response>) => Promise<A>,
  sources?: readonly unknown[]
) =>
  Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const config = yield* loadSources(sources);
        const fetch = yield* makeLocalApp(
          Number(new URL(ORIGIN).port),
          services,
          config
        );
        return yield* Effect.promise(() => run(fetch));
      })
    )
  );
