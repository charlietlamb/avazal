import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";
import { CalendarPushHeaders } from "../../calendar/calendar";

export const PushEnvelope = Schema.Struct({
  message: Schema.Struct({
    data: Schema.String,
    messageId: Schema.optional(Schema.String),
  }),
  subscription: Schema.optional(Schema.String),
});

export class WebhooksApi extends HttpApiGroup.make("webhooks")
  .add(
    HttpApiEndpoint.post("gmail", "/webhooks/gmail")
      .setPayload(PushEnvelope)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.Unauthorized)
  )
  .add(
    HttpApiEndpoint.post("calendar", "/webhooks/calendar")
      .setHeaders(CalendarPushHeaders)
      .addSuccess(HttpApiSchema.Empty(200))
  ) {}
