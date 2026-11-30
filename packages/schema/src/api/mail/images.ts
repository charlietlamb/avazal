import { HttpApiEndpoint, HttpApiError, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { IMAGE_PROXY_PATH } from "../../mail/content/email-images";

export class ImagesApi extends HttpApiGroup.make("images").add(
  HttpApiEndpoint.get("proxy", `${IMAGE_PROXY_PATH}/:signature`)
    .setPath(Schema.Struct({ signature: Schema.String }))
    .setUrlParams(Schema.Struct({ u: Schema.String }))
    .addError(HttpApiError.NotFound)
) {}
