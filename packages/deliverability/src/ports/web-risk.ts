import { Context, type Effect } from "effect";

export interface WebRiskShape {
  readonly unsafe: (
    urls: readonly string[]
  ) => Effect.Effect<readonly string[]>;
}

export class WebRisk extends Context.Tag("@avazal/deliverability/WebRisk")<
  WebRisk,
  WebRiskShape
>() {}
