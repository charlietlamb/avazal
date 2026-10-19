import { HttpApiEndpoint, HttpApiError, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { DomainHealth } from "./deliverability";
import { Authentication } from "./mail";

const DomainPath = Schema.Struct({ domain: Schema.String });

export class SendingHealthApi extends HttpApiGroup.make("sendingHealth")
  .add(
    HttpApiEndpoint.get("overview", "/v1/mail/sending-health").addSuccess(
      Schema.Array(DomainHealth)
    )
  )
  .add(
    HttpApiEndpoint.post("check", "/v1/mail/sending-health/:domain/check")
      .setPath(DomainPath)
      .addSuccess(DomainHealth)
      .addError(HttpApiError.NotFound)
  )
  .middleware(Authentication) {}
