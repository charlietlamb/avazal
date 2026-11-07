import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";

export class ChatWebhooksApi extends HttpApiGroup.make("chatWebhooks")
  .add(
    HttpApiEndpoint.post("slackEvents", "/webhooks/slack/events")
      .addSuccess(Schema.Unknown)
      .addError(HttpApiError.Unauthorized)
  )
  .add(
    HttpApiEndpoint.post("slackInteractivity", "/webhooks/slack/interactivity")
      .addSuccess(HttpApiSchema.Empty(200))
      .addError(HttpApiError.Unauthorized)
  ) {}
