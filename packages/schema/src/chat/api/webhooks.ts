import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";

export class GithubWebhooksApi extends HttpApiGroup.make("githubWebhooks").add(
  HttpApiEndpoint.post("events", "/webhooks/github/events")
    .addSuccess(HttpApiSchema.Empty(202))
    .addError(HttpApiError.Unauthorized)
    .addError(HttpApiError.BadRequest)
    .addError(HttpApiError.ServiceUnavailable)
) {}

export class ChatWebhooksApi extends HttpApiGroup.make("chatWebhooks")
  .add(
    HttpApiEndpoint.post("slackEvents", "/webhooks/slack/events")
      .addSuccess(Schema.Unknown)
      .addError(HttpApiError.Unauthorized)
      .addError(HttpApiError.BadRequest)
      .addError(HttpApiError.ServiceUnavailable)
  )
  .add(
    HttpApiEndpoint.post("slackInteractivity", "/webhooks/slack/interactivity")
      .addSuccess(HttpApiSchema.Empty(200))
      .addError(HttpApiError.Unauthorized)
      .addError(HttpApiError.BadRequest)
      .addError(HttpApiError.ServiceUnavailable)
  ) {}
