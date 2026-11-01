import { Context, Duration, Effect, Layer, Option } from "effect";
import {
  ImageUnavailable,
  imageType,
  imageUrl,
  type RemoteImage,
} from "../domain/remote-image";
import {
  discard,
  header,
  makePublicHttp,
  type PublicHttpOptions,
  readCapped,
} from "./public-http";

export type { ResolveHost } from "./public-http";
export type RemoteImagesOptions = PublicHttpOptions;

export interface RemoteImagesShape {
  readonly fetch: (url: string) => Effect.Effect<RemoteImage, ImageUnavailable>;
}

export class RemoteImages extends Context.Tag("@avazal/mail/RemoteImages")<
  RemoteImages,
  RemoteImagesShape
>() {}

const MAX_BYTES = 5 * 1024 * 1024;
const TIMEOUT = Duration.seconds(10);

const unavailable = (reason: string) => new ImageUnavailable({ reason });

const USER_AGENT = "Mozilla/5.0 (compatible; AvazalImageProxy/1.0)";

export const makeRemoteImages = (
  options: RemoteImagesOptions = {}
): RemoteImagesShape => {
  const publicHttp = makePublicHttp(options, {
    accept: "image/*",
    userAgent: USER_AGENT,
  });

  const fetchImage = Effect.fn("RemoteImages.fetch")(
    function* (raw: string) {
      const url = imageUrl(raw);
      if (Option.isNone(url)) {
        return yield* unavailable("unsupported url");
      }
      const response = yield* publicHttp.open(url.value).pipe(
        Effect.retry({
          times: 1,
          while: (error) => error.reason === "fetch failed",
        }),
        Effect.mapError((error) => unavailable(error.reason))
      );
      const status = response.statusCode ?? 0;
      const contentType = imageType(header(response, "content-type"));
      const declared = Number(header(response, "content-length") ?? 0);
      const ok = status >= 200 && status < 300;
      if (!ok || Option.isNone(contentType) || declared > MAX_BYTES) {
        yield* discard(response);
        return yield* unavailable(`unusable response ${status}`);
      }
      const bytes = yield* Effect.tryPromise({
        try: () => readCapped(response, MAX_BYTES),
        catch: () => unavailable("too large"),
      });
      return { bytes, contentType: contentType.value };
    },
    (effect, raw) =>
      effect.pipe(
        Effect.timeoutFail({
          duration: TIMEOUT,
          onTimeout: () => unavailable("timed out"),
        }),
        Effect.annotateLogs({
          host: imageUrl(raw).pipe(
            Option.map((url) => url.host),
            Option.getOrElse(() => "")
          ),
        })
      )
  );

  return RemoteImages.of({ fetch: fetchImage });
};

export const RemoteImagesLive = Layer.sync(RemoteImages, () =>
  makeRemoteImages()
);
