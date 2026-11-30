import { HttpApiEndpoint, HttpApiError, HttpApiGroup } from "@effect/platform";
import {
  ChangeRequestAccess,
  ChangeRequestStarted,
  StartChangeRequest,
} from "../change-requests";
import { RateLimited } from "../errors";
import { Authentication } from "./authentication";

export class ChangeRequestsApi extends HttpApiGroup.make("changeRequests")
  .add(
    HttpApiEndpoint.get("access", "/v1/change-requests/access").addSuccess(
      ChangeRequestAccess
    )
  )
  .add(
    HttpApiEndpoint.post("start", "/v1/change-requests")
      .setPayload(StartChangeRequest)
      .addSuccess(ChangeRequestStarted, { status: 201 })
      .addError(RateLimited)
      .addError(HttpApiError.NotFound)
      .addError(HttpApiError.ServiceUnavailable)
  )
  .middleware(Authentication) {}
