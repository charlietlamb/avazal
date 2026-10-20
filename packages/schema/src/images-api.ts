import { HttpApiEndpoint, HttpApiError, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";

export class ImagesApi extends HttpApiGroup.make("images").add(
  HttpApiEndpoint.get("proxy", "/v1/mail/image/:signature/:target")
    .setPath(Schema.Struct({ signature: Schema.String, target: Schema.String }))
    .addError(HttpApiError.NotFound)
) {}
