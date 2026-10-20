import { HttpApiEndpoint, HttpApiError, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { Authentication } from "./mail";

export class ImagesApi extends HttpApiGroup.make("images")
  .add(
    HttpApiEndpoint.get("proxy", "/v1/mail/image")
      .setUrlParams(Schema.Struct({ url: Schema.String }))
      .addError(HttpApiError.NotFound)
  )
  .middleware(Authentication) {}
