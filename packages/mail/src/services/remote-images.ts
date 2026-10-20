import { lookup } from "node:dns/promises";
import { Context, Duration, Effect, Layer, Option } from "effect";
import {
  ImageUnavailable,
  imageType,
  imageUrl,
  isPublicAddress,
  type RemoteImage,
} from "../domain/remote-image";

export type ResolveHost = (hostname: string) => Promise<readonly string[]>;

export interface RemoteImagesShape {
  readonly fetch: (url: string) => Effect.Effect<RemoteImage, ImageUnavailable>;
}

export class RemoteImages extends Context.Tag("@avazal/mail/RemoteImages")<
  RemoteImages,
  RemoteImagesShape
>() {}

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_REDIRECTS = 3;
const TIMEOUT = Duration.seconds(10);
const REDIRECTS = new Set([301, 302, 303, 307, 308]);

const unavailable = (reason: string) => new ImageUnavailable({ reason });

const readCapped = async (response: Response) => {
  const reader = response.body?.getReader();
  if (!reader) {
    return new Uint8Array();
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel();
      throw new Error("too large");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
};

const discard = (response: Response) =>
  Effect.promise(() => response.body?.cancel() ?? Promise.resolve());

export const makeRemoteImages = (resolve: ResolveHost): RemoteImagesShape => {
  const ensurePublic = (url: URL) =>
    Effect.tryPromise({
      try: () => resolve(url.hostname.replace(/^\[|\]$/g, "")),
      catch: () => unavailable("unresolvable host"),
    }).pipe(
      Effect.filterOrFail(
        (addresses) => addresses.length > 0 && addresses.every(isPublicAddress),
        () => unavailable("private address")
      )
    );

  const request = (
    url: URL,
    redirects: number
  ): Effect.Effect<Response, ImageUnavailable> =>
    Effect.gen(function* () {
      yield* ensurePublic(url);
      const response = yield* Effect.tryPromise({
        try: (signal) =>
          fetch(url, {
            redirect: "manual",
            signal,
            headers: { accept: "image/*" },
          }),
        catch: () => unavailable("fetch failed"),
      });
      if (!REDIRECTS.has(response.status)) {
        return response;
      }
      yield* discard(response);
      const next = imageUrl(response.headers.get("location") ?? "", url);
      if (Option.isNone(next) || redirects >= MAX_REDIRECTS) {
        return yield* unavailable("bad redirect");
      }
      return yield* request(next.value, redirects + 1);
    });

  const fetchImage = Effect.fn("RemoteImages.fetch")(
    function* (raw: string) {
      const url = imageUrl(raw);
      if (Option.isNone(url)) {
        return yield* unavailable("unsupported url");
      }
      const response = yield* request(url.value, 0);
      const contentType = imageType(response.headers.get("content-type"));
      const declared = Number(response.headers.get("content-length") ?? 0);
      if (!response.ok || Option.isNone(contentType) || declared > MAX_BYTES) {
        yield* discard(response);
        return yield* unavailable(`unusable response ${response.status}`);
      }
      const bytes = yield* Effect.tryPromise({
        try: () => readCapped(response),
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

const resolveHost: ResolveHost = async (hostname) =>
  (await lookup(hostname, { all: true, verbatim: true })).map(
    (entry) => entry.address
  );

export const RemoteImagesLive = Layer.sync(RemoteImages, () =>
  makeRemoteImages(resolveHost)
);
