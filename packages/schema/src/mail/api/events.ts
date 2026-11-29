import { HttpApiEndpoint, HttpApiError, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { Authentication } from "../../authentication";

export const MailHint = Schema.Struct({
  accountId: Schema.String,
  seq: Schema.Number,
});
export type MailHint = typeof MailHint.Type;

const StoredMailEvent = Schema.Struct({
  seq: Schema.Number,
  type: Schema.String,
  payload: Schema.Unknown,
  createdAt: Schema.Date,
});
export type StoredMailEvent = typeof StoredMailEvent.Type;

export const MailEventPage = Schema.Struct({
  events: Schema.Array(StoredMailEvent),
});

export const MailEventHeads = Schema.Record({
  key: Schema.String,
  value: Schema.Number,
});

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
