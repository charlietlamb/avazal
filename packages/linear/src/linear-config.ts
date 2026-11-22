import {
  optionalRedacted,
  optionalString,
  providerOrigin,
} from "@avazal/config";
import { Config, Option } from "effect";

export const linearOrigins = Config.all({
  api: providerOrigin("LINEAR_API_ORIGIN", "https://api.linear.app"),
  app: providerOrigin("LINEAR_APP_ORIGIN", "https://linear.app"),
});

export const linearAppConfig = Config.all({
  clientId: optionalString("LINEAR_CLIENT_ID"),
  clientSecret: optionalRedacted("LINEAR_CLIENT_SECRET"),
}).pipe(Config.map(Option.all));

export const linearWebhookSecret = optionalRedacted("LINEAR_WEBHOOK_SECRET");
