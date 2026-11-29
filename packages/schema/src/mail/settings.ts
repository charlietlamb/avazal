import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";
import { Authentication } from "../authentication";
import { Capability, GrantState } from "../providers/capability";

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

export const PermissionRequest = Schema.Struct({
  accountId: Schema.optional(Schema.String),
  capability: Capability,
});
export type PermissionRequest = typeof PermissionRequest.Type;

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
    HttpApiEndpoint.post("requestPermission", "/v1/mail/permissions")
      .setPayload(PermissionRequest)
      .addSuccess(Schema.Void)
      .addError(HttpApiError.NotFound)
  )
  .middleware(Authentication) {}
