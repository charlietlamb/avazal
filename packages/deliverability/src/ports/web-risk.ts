import { Context, Effect, Layer } from "effect";

export interface WebRiskShape {
  readonly unsafe: (
    urls: readonly string[]
  ) => Effect.Effect<readonly string[]>;
}

export class WebRisk extends Context.Tag("@avazal/deliverability/WebRisk")<
  WebRisk,
  WebRiskShape
>() {}

export const TestWebRisk = (flagged: readonly string[]) =>
  Layer.succeed(
    WebRisk,
    WebRisk.of({
      unsafe: (urls) =>
        Effect.succeed(urls.filter((url) => flagged.includes(url))),
    })
  );
