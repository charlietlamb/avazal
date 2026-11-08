import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";
import { Authentication } from "../principal";
import { SenderOverride } from "./ai";
import { Capability, GrantState } from "./sending/deliverability";

export const MailboxConnection = Schema.Struct({
  providerId: Schema.String,
  accountId: Schema.String,
});
export type MailboxConnection = typeof MailboxConnection.Type;

export const ConnectedMailbox = Schema.Struct({
  id: Schema.String,
  email: Schema.NullOr(Schema.String),
  provider: Schema.String,
  status: Schema.String,
  statusReason: Schema.NullOr(Schema.String),
  connection: Schema.NullOr(MailboxConnection),
  grants: Schema.Record({ key: Capability, value: GrantState }),
});
export type ConnectedMailbox = typeof ConnectedMailbox.Type;

export const SenderRule = Schema.Struct({
  accountId: Schema.String,
  mailboxEmail: Schema.NullOr(Schema.String),
  senderEmail: Schema.String,
  override: SenderOverride,
  updatedAt: Schema.Date,
});
export type SenderRule = typeof SenderRule.Type;

export class MailSettingsApi extends HttpApiGroup.make("mailSettings")
  .add(
    HttpApiEndpoint.get("mailboxes", "/v1/mail/mailboxes").addSuccess(
      Schema.Array(ConnectedMailbox)
    )
  )
  .add(
    HttpApiEndpoint.post("reimport", "/v1/mail/mailboxes/:mailboxId/reimport")
      .setPath(Schema.Struct({ mailboxId: Schema.String }))
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.get("senders", "/v1/mail/senders").addSuccess(
      Schema.Array(SenderRule)
    )
  )
  .middleware(Authentication) {}
