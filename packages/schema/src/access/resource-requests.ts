import { HttpApiEndpoint, HttpApiError, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { RateLimited } from "../errors";
import { IdText } from "../ids/prefixed-id";

export const RESOURCE_ACCESS_REQUESTS_PATH = "/v1/access/requests";

export const MY_RESOURCE_ACCESS_REQUEST_PATH = "/v1/access/requests/mine";

const ResourceAccessRequestInput = Schema.Struct({
  sourceObjectId: IdText.pipe(
    Schema.trimmed(),
    Schema.minLength(1),
    Schema.maxLength(256)
  ),
});

export const ResourceAccessRequestReceipt = Schema.Struct({
  id: Schema.String,
  email: Schema.String,
  status: Schema.Literal("pending"),
  sourceObjectId: Schema.String,
  createdAt: Schema.DateTimeUtc,
});

export const ResourceAccessRequestStatus = Schema.Struct({
  sent: Schema.Boolean,
});

export class ResourceAccessRequestsApi extends HttpApiGroup.make(
  "resourceAccessRequests"
)
  .add(
    HttpApiEndpoint.post("create", RESOURCE_ACCESS_REQUESTS_PATH)
      .setPayload(ResourceAccessRequestInput)
      .addSuccess(ResourceAccessRequestReceipt)
      .addError(RateLimited)
      .addError(HttpApiError.Unauthorized)
  )
  .add(
    HttpApiEndpoint.get("status", RESOURCE_ACCESS_REQUESTS_PATH)
      .setUrlParams(ResourceAccessRequestInput)
      .addSuccess(ResourceAccessRequestStatus)
      .addError(HttpApiError.Unauthorized)
  )
  .add(
    HttpApiEndpoint.get("mine", MY_RESOURCE_ACCESS_REQUEST_PATH)
      .addSuccess(Schema.NullOr(ResourceAccessRequestReceipt))
      .addError(HttpApiError.Unauthorized)
  ) {}
