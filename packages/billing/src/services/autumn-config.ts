import { optionalRedacted } from "@avazal/config";
import { Config, Context, Layer, type Option, type Redacted } from "effect";

export interface AutumnConfigShape {
  readonly apiUrl: string;
  readonly secretKey: Option.Option<Redacted.Redacted>;
}

export class AutumnConfig extends Context.Tag("@avazal/billing/AutumnConfig")<
  AutumnConfig,
  AutumnConfigShape
>() {}

export const AutumnConfigLive = Layer.effect(
  AutumnConfig,
  Config.all({
    apiUrl: Config.string("AUTUMN_API_URL").pipe(
      Config.withDefault("https://api.useautumn.com")
    ),
    secretKey: optionalRedacted("AUTUMN_SECRET_KEY"),
  })
);
