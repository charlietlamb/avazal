import type {
  ImageUnavailable,
  RemoteImage,
} from "@avazal/mail/domain/pages/remote-image";
import { HttpApiError, HttpServerResponse } from "@effect/platform";
import { Effect } from "effect";

export const imageResponse =
  (cacheControl: string) =>
  (load: Effect.Effect<RemoteImage, ImageUnavailable>) =>
    load.pipe(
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
        Effect.logDebug("image unavailable", error.reason).pipe(
          Effect.zipRight(new HttpApiError.NotFound())
        )
      )
    );
