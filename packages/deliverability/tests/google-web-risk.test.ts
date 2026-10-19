import { expect, test } from "bun:test";
import { FetchHttpClient } from "@effect/platform";
import { Effect, Layer, Option } from "effect";
import { WebRisk } from "../src/ports/web-risk";
import { GoogleWebRiskLive } from "../src/services/google-web-risk";
import { WebRiskConfig } from "../src/services/web-risk-config";

test("without an API key Web Risk checks nothing and flags nothing", async () => {
  const requested: string[] = [];
  const recording = Layer.succeed(FetchHttpClient.Fetch, ((
    input: RequestInfo | URL
  ) => {
    requested.push(String(input));
    return Promise.resolve(Response.json({}));
  }) as typeof fetch);
  const unsafe = await Effect.runPromise(
    Effect.flatMap(WebRisk, (webRisk) =>
      webRisk.unsafe([
        "https://bit.ly/x",
        "http://malware.testing.google.test/",
      ])
    ).pipe(
      Effect.provide(GoogleWebRiskLive),
      Effect.provide(
        Layer.succeed(WebRiskConfig, {
          apiUrl: "http://web-risk.test",
          apiKey: Option.none(),
        })
      ),
      Effect.provide(FetchHttpClient.layer),
      Effect.provide(recording)
    )
  );
  expect(unsafe).toEqual([]);
  expect(requested).toEqual([]);
});
