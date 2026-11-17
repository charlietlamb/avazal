import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";
import { ReauthenticationRequired } from "./organization";
import { Authentication } from "./principal";

export class OwnershipTransferRequired extends Schema.TaggedError<OwnershipTransferRequired>()(
  "OwnershipTransferRequired",
  {},
  HttpApiSchema.annotations({ status: 409 })
) {}
export class AccountConfirmationMismatch extends Schema.TaggedError<AccountConfirmationMismatch>()(
  "AccountConfirmationMismatch",
  {},
  HttpApiSchema.annotations({ status: 400 })
) {}
export const AccountDeletionStatus = Schema.Struct({
  scheduledAt: Schema.NullOr(Schema.String),
});
export type AccountDeletionStatus = typeof AccountDeletionStatus.Type;

export class AccountApi extends HttpApiGroup.make("account")
  .add(
    HttpApiEndpoint.get("deletionStatus", "/v1/account/deletion").addSuccess(
      AccountDeletionStatus
    )
  )
  .add(
    HttpApiEndpoint.post("requestDeletion", "/v1/account/deletion")
      .setPayload(Schema.Struct({ confirmation: Schema.String }))
      .addSuccess(AccountDeletionStatus)
      .addError(OwnershipTransferRequired)
      .addError(AccountConfirmationMismatch)
      .addError(ReauthenticationRequired)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.del("cancelDeletion", "/v1/account/deletion").addSuccess(
      AccountDeletionStatus
    )
  )
  .middleware(Authentication) {}
