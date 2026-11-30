import { HttpApiEndpoint, HttpApiError, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { MailEventHeads, MailEventPage } from "../../mail/api/events";
import { Authentication } from "../authentication";

export class MailEventsApi extends HttpApiGroup.make("mailEvents")
  .add(HttpApiEndpoint.get("stream", "/v1/mail/events"))
  .add(
    HttpApiEndpoint.get("heads", "/v1/mail/events/heads").addSuccess(
      MailEventHeads
    )
  )
  .add(
    HttpApiEndpoint.get("list", "/v1/mail/events/list")
      .setUrlParams(
        Schema.Struct({
          accountId: Schema.String,
          after: Schema.NumberFromString.pipe(
            Schema.int(),
            Schema.nonNegative()
          ),
        })
      )
      .addSuccess(MailEventPage)
      .addError(HttpApiError.NotFound)
  )
  .middleware(Authentication) {}
