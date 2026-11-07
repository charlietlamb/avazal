import { ImageLinks } from "@avazal/mail/services/media/image-links";
import { RemoteImages } from "@avazal/mail/services/media/remote-images";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { HttpApiBuilder, HttpApiError } from "@effect/platform";
import { Effect, Option } from "effect";
import { imageResponse } from "../../http/image-response";

const proxiedResponse = imageResponse("public, max-age=2592000, immutable");

export const ImagesApiLive = HttpApiBuilder.group(
  AvazalApi,
  "images",
  (handlers) =>
    Effect.gen(function* () {
      const links = yield* ImageLinks;
      const images = yield* RemoteImages;

      return handlers.handle("proxy", ({ path, urlParams }) =>
        Option.match(links.target(path.signature, urlParams.u), {
          onNone: () => Effect.fail(new HttpApiError.NotFound()),
          onSome: (url) => proxiedResponse(images.fetch(url)),
        }).pipe(Effect.withSpan("ImagesApi.proxy"))
      );
    })
);
