import { optionalRedacted } from "@avazal/config";
import { HttpClient, HttpClientRequest } from "@effect/platform";
import { Config, Context, Layer, type Option, Redacted } from "effect";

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

export const autumnClient = (
  http: HttpClient.HttpClient,
  apiUrl: string,
  secretKey: Redacted.Redacted
) =>
  http.pipe(
    HttpClient.mapRequest((request) =>
      request.pipe(
        HttpClientRequest.prependUrl(apiUrl),
        HttpClientRequest.bearerToken(Redacted.value(secretKey))
      )
    ),
    HttpClient.filterStatusOk
  );
