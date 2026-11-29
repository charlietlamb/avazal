import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";

export const OPEN_GRAPH_PATH = "/v1/og/:id";

export const GENERIC_SHARE_TITLE = "Shared from Avazal";

export const OpenGraphPage = Schema.String.pipe(
  HttpApiSchema.withEncoding({
    kind: "Text",
    contentType: "text/html; charset=utf-8",
  })
);

export class OpenGraphApi extends HttpApiGroup.make("openGraph").add(
  HttpApiEndpoint.get("object", OPEN_GRAPH_PATH)
    .setPath(Schema.Struct({ id: Schema.String.pipe(Schema.maxLength(256)) }))
    .addSuccess(OpenGraphPage)
) {}
