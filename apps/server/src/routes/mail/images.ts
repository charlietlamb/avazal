import { RemoteImages } from "@avazal/mail/remote-images";
import { HttpApiError, HttpServerResponse } from "@effect/platform";
import { Effect } from "effect";

export const proxyImage = ({
  urlParams,
}: {
  readonly urlParams: { readonly url: string };
}) =>
  Effect.gen(function* () {
    const image = yield* (yield* RemoteImages).fetch(urlParams.url);
    return HttpServerResponse.uint8Array(image.bytes, {
      contentType: image.contentType,
      headers: {
        "cache-control": "private, max-age=86400",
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
