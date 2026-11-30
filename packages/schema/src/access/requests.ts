import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiMiddleware,
} from "@effect/platform";
import { Context, Schema } from "effect";
import { UserId } from "../principal";
import { KeyRequired } from "../public/agent-authentication";

export const AccessRequestStatus = Schema.Literal("pending", "approved");
export type AccessRequestStatus = typeof AccessRequestStatus.Type;

export const AccessRequest = Schema.Struct({
  id: Schema.String,
  email: Schema.String,
  status: AccessRequestStatus,
  referrerUserId: Schema.optional(UserId),
  sourceObjectId: Schema.optional(Schema.String),
  createdAt: Schema.DateTimeUtc,
  reviewedAt: Schema.optional(Schema.DateTimeUtc),
});
export type AccessRequest = typeof AccessRequest.Type;

export const AccessRequestInput = Schema.Struct({
  email: Schema.Trim.pipe(
    Schema.pattern(/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/),
    Schema.maxLength(254)
  ),
  sourceObjectId: Schema.optional(Schema.String),
  referrerUserId: Schema.optional(UserId),
});
export type AccessRequestInput = typeof AccessRequestInput.Type;

export const PendingIdentity = Schema.Struct({
  userId: UserId,
  email: Schema.String,
});
export type PendingIdentity = typeof PendingIdentity.Type;

export class PendingUser extends Context.Tag("@avazal/schema/PendingUser")<
  PendingUser,
  PendingIdentity
>() {}

export class PendingAuthentication extends HttpApiMiddleware.Tag<PendingAuthentication>()(
  "PendingAuthentication",
  {
    failure: Schema.Union(HttpApiError.Unauthorized, KeyRequired),
    provides: PendingUser,
  }
) {}

export const ACCESS_REQUESTS_PATH = "/v1/access/requests";
export const MY_ACCESS_REQUEST_PATH = "/v1/access/requests/mine";

export class AccessRequestsApi extends HttpApiGroup.make("accessRequests")
  .add(
    HttpApiEndpoint.post("create", ACCESS_REQUESTS_PATH)
      .setPayload(AccessRequestInput)
      .addSuccess(AccessRequest)
  )
  .add(
    HttpApiEndpoint.get("mine", MY_ACCESS_REQUEST_PATH).addSuccess(
      Schema.NullOr(AccessRequest)
    )
  )
  .middleware(PendingAuthentication) {}
