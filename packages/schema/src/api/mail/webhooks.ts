import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { CalendarPushHeaders } from "../../calendar/calendar";
import { PushEnvelope } from "../../mail/api/webhooks";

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
