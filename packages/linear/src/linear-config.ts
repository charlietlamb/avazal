import {
  optionalRedacted,
  optionalString,
  providerOrigin,
} from "@avazal/config";
import { Config, Context, Layer, Option, Redacted } from "effect";

const linearConfig = Config.all({
  apiOrigin: providerOrigin("LINEAR_API_ORIGIN", "https://api.linear.app"),
  appOrigin: providerOrigin("LINEAR_APP_ORIGIN", "https://linear.app"),
  app: Config.all({
    clientId: optionalString("LINEAR_CLIENT_ID"),
    clientSecret: optionalRedacted("LINEAR_CLIENT_SECRET"),
  }).pipe(Config.map(Option.all)),
  webhookSecret: optionalRedacted("LINEAR_WEBHOOK_SECRET"),
});

export class LinearConfig extends Context.Tag("@avazal/linear/LinearConfig")<
  LinearConfig,
  Config.Config.Success<typeof linearConfig>
>() {}

export const LinearConfigLive = Layer.effect(LinearConfig, linearConfig);

export const linearConfigAt = (app: {
  readonly origin: string;
  readonly clientId: string;
  readonly clientSecret: string;
  readonly webhookSecret: string;
}) =>
  Layer.succeed(LinearConfig, {
    apiOrigin: app.origin,
    appOrigin: app.origin,
    app: Option.some({
      clientId: app.clientId,
      clientSecret: Redacted.make(app.clientSecret),
    }),
    webhookSecret: Option.some(Redacted.make(app.webhookSecret)),
  });
