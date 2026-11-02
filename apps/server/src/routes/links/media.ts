import { type ColorScheme, LinkMedia } from "@avazal/mail/link-media";
import { HttpApiError, HttpServerResponse } from "@effect/platform";
import { Effect } from "effect";

const ICON_CACHE = "private, max-age=86400";
const IMAGE_CACHE = "private, max-age=600";

const serve = (
  cacheControl: string,
  load: (
    media: typeof LinkMedia.Service
  ) => ReturnType<typeof LinkMedia.Service.image>
) =>
  LinkMedia.pipe(
    Effect.flatMap(load),
    Effect.map((image) =>
      HttpServerResponse.uint8Array(image.bytes, {
        contentType: image.contentType,
        headers: {
          "cache-control": cacheControl,
          "content-security-policy": "default-src 'none'; sandbox",
          "x-content-type-options": "nosniff",
        },
      })
    ),
    Effect.catchTag("ImageUnavailable", (error) =>
      Effect.logDebug("link media unavailable", error.reason).pipe(
        Effect.zipRight(new HttpApiError.NotFound())
      )
    )
  );

export const linkIcon = ({
  urlParams,
}: {
  readonly urlParams: { readonly url: string; readonly scheme: ColorScheme };
}) =>
  serve(ICON_CACHE, (media) =>
    media.icon(urlParams.url, urlParams.scheme)
  ).pipe(Effect.withSpan("LinkTitlesApi.icon"));

export const linkImage = ({
  urlParams,
}: {
  readonly urlParams: { readonly url: string };
}) =>
  serve(IMAGE_CACHE, (media) => media.image(urlParams.url)).pipe(
    Effect.withSpan("LinkTitlesApi.image")
  );
