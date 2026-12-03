import { HttpApiEndpoint, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { Authentication } from "../authentication";

export const NOTICE_CLAIM_PATH = "/v1/notices/claim";
export const NOTICE_RELEASE_PATH = "/v1/notices/claim/release";
export const NOTICE_ACK_PATH = "/v1/notices/claim/ack";
export const NOTICE_LEASE_MS = 15_000;
export const NOTICE_OFFERS_PATH = "/v1/notices/events?claim=client";

const Claim = Schema.Struct({
  id: Schema.String.pipe(Schema.minLength(1), Schema.maxLength(2048)),
  clientId: Schema.UUID,
});

export class NoticesApi extends HttpApiGroup.make("notices")
  .add(
    HttpApiEndpoint.get("stream", "/v1/notices/events").setUrlParams(
      Schema.Struct({ claim: Schema.optional(Schema.Literal("client")) })
    )
  )
  .add(
    HttpApiEndpoint.post("claim", NOTICE_CLAIM_PATH)
      .setPayload(Claim)
      .addSuccess(Schema.Boolean)
  )
  .add(
    HttpApiEndpoint.post("release", NOTICE_RELEASE_PATH)
      .setPayload(Claim)
      .addSuccess(Schema.Boolean)
  )
  .add(
    HttpApiEndpoint.post("acknowledge", NOTICE_ACK_PATH)
      .setPayload(Claim)
      .addSuccess(Schema.Boolean)
  )
  .middleware(Authentication) {}
