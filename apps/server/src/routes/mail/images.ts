import { ImageLinks } from "@avazal/mail/image-links";
import { RemoteImages } from "@avazal/mail/remote-images";
import { HttpApiError, HttpServerResponse } from "@effect/platform";
import { Effect, Option } from "effect";

export const proxyImage = ({
  path,
  urlParams,
}: {
  readonly path: { readonly signature: string };
  readonly urlParams: { readonly u: string };
}) =>
  Effect.gen(function* () {
    const url = (yield* ImageLinks).target(path.signature, urlParams.u);
    if (Option.isNone(url)) {
      return yield* new HttpApiError.NotFound();
    }
    const image = yield* (yield* RemoteImages).fetch(url.value);
    return HttpServerResponse.uint8Array(image.bytes, {
      contentType: image.contentType,
      headers: {
        "cache-control": "public, max-age=2592000, immutable",
        "content-security-policy": "default-src 'none'; sandbox",
        "x-content-type-options": "nosniff",
      },
    });
  }).pipe(
    Effect.catchTag("ImageUnavailable", (error) =>
      Effect.logDebug("remote image unavailable", error.reason).pipe(
        Effect.zipRight(new HttpApiError.NotFound())
      )
    ),
    Effect.withSpan("ImagesApi.proxy")
  );
