import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";
import { ConnectedMailbox, PermissionRequest } from "../../mail/settings";
import { Authentication } from "../authentication";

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
