import { lookup as dnsLookup } from "node:dns";
import http, { type IncomingMessage } from "node:http";
import https from "node:https";
import { isIP, type LookupFunction } from "node:net";
import { Context, Duration, Effect, Layer, Option } from "effect";
import {
  ImageUnavailable,
  imageType,
  imageUrl,
  isPublicAddress,
  type RemoteImage,
} from "../domain/remote-image";

export type ResolveHost = (
  hostname: string,
  done: (error: Error | null, addresses: readonly string[]) => void
) => void;

export interface RemoteImagesOptions {
  readonly allow?: (address: string) => boolean;
  readonly resolve?: ResolveHost;
}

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

const USER_AGENT = "Mozilla/5.0 (compatible; AvazalImageProxy/1.0)";

const readCapped = async (response: IncomingMessage) => {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response) {
    const bytes = chunk as Uint8Array;
    size += bytes.byteLength;
    if (size > MAX_BYTES) {
      response.destroy();
      throw new Error("too large");
    }
    chunks.push(bytes);
  }
  return new Uint8Array(Buffer.concat(chunks));
};

const discard = (response: IncomingMessage) =>
  Effect.sync(() => response.destroy());

const header = (response: IncomingMessage, name: string) => {
  const value = response.headers[name];
  return Array.isArray(value) ? (value[0] ?? null) : (value ?? null);
};

const systemResolve: ResolveHost = (hostname, done) =>
  dnsLookup(hostname, { all: true, verbatim: true }, (error, entries) =>
    done(error, error ? [] : entries.map((entry) => entry.address))
  );

export const makeRemoteImages = ({
  allow = isPublicAddress,
  resolve = systemResolve,
}: RemoteImagesOptions = {}): RemoteImagesShape => {
  const pinnedLookup: LookupFunction = (hostname, options, callback) =>
    resolve(hostname, (error, addresses) => {
      if (error) {
        return callback(error, "", 0);
      }
      if (addresses.length === 0 || !addresses.every(allow)) {
        return callback(new Error("private address"), "", 0);
      }
      const entries = addresses.map((address) => ({
        address,
        family: isIP(address),
      }));
      if (options.all) {
        return callback(null, entries);
      }
      const [first] = entries;
      return callback(null, first?.address ?? "", first?.family ?? 0);
    });

  const get = (url: URL, signal: AbortSignal) =>
    new Promise<IncomingMessage>((done, fail) => {
      const client = url.protocol === "https:" ? https : http;
      client
        .get(
          url,
          {
            lookup: pinnedLookup,
            signal,
            headers: { accept: "image/*", "user-agent": USER_AGENT },
          },
          done
        )
        .on("error", fail);
    });

  const request = (
    url: URL,
    redirects: number
  ): Effect.Effect<IncomingMessage, ImageUnavailable> =>
    Effect.gen(function* () {
      const host = url.hostname.replace(/^\[|\]$/g, "");
      if (isIP(host) !== 0 && !allow(host)) {
        return yield* unavailable("private address");
      }
      const response = yield* Effect.tryPromise({
        try: (signal) => get(url, signal),
        catch: () => unavailable("fetch failed"),
      });
      if (!REDIRECTS.has(response.statusCode ?? 0)) {
        return response;
      }
      yield* discard(response);
      const next = imageUrl(header(response, "location") ?? "", url);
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
      const response = yield* request(url.value, 0).pipe(
        Effect.retry({
          times: 1,
          while: (error) => error.reason === "fetch failed",
        })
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

export const RemoteImagesLive = Layer.sync(RemoteImages, () =>
  makeRemoteImages()
);
