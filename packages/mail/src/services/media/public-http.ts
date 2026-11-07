import { lookup as dnsLookup } from "node:dns";
import http, { type IncomingMessage } from "node:http";
import https from "node:https";
import { isIP, type LookupFunction } from "node:net";
import { Data, Effect, Option } from "effect";
import { imageUrl, isPublicAddress } from "../../domain/pages/remote-image";

type ResolveHost = (
  hostname: string,
  done: (error: Error | null, addresses: readonly string[]) => void
) => void;

export interface PublicHttpOptions {
  readonly allow?: (address: string) => boolean;
  readonly resolve?: ResolveHost;
}

export class PublicFetchFailed extends Data.TaggedError("PublicFetchFailed")<{
  readonly reason: string;
}> {}

const MAX_REDIRECTS = 3;
const REDIRECTS = new Set([301, 302, 303, 307, 308]);

const failed = (reason: string) => new PublicFetchFailed({ reason });

const systemResolve: ResolveHost = (hostname, done) =>
  dnsLookup(hostname, { all: true, verbatim: true }, (error, entries) =>
    done(error, error ? [] : entries.map((entry) => entry.address))
  );

export const header = (response: IncomingMessage, name: string) => {
  const value = response.headers[name];
  return Array.isArray(value) ? (value[0] ?? null) : (value ?? null);
};

const discard = (response: IncomingMessage) =>
  Effect.sync(() => response.destroy());

export const readCapped = async (
  response: IncomingMessage,
  maxBytes: number
): Promise<Option.Option<Uint8Array>> => {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response) {
    const bytes = chunk as Uint8Array;
    size += bytes.byteLength;
    if (size > maxBytes) {
      response.destroy();
      return Option.none();
    }
    chunks.push(bytes);
  }
  return Option.some(new Uint8Array(Buffer.concat(chunks)));
};

export const readPrefix = async (
  response: IncomingMessage,
  maxBytes: number
) => {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response) {
    const bytes = chunk as Uint8Array;
    chunks.push(bytes.subarray(0, maxBytes - size));
    size += bytes.byteLength;
    if (size >= maxBytes) {
      response.destroy();
      break;
    }
  }
  return new Uint8Array(Buffer.concat(chunks));
};

export const responseUrl = (response: IncomingMessage, requested: URL) => {
  const { req } = response as IncomingMessage & {
    readonly req?: {
      readonly host?: string;
      readonly path?: string;
      readonly protocol?: string;
    };
  };
  return req?.host === undefined || req.path === undefined
    ? requested
    : new URL(req.path, `${req.protocol ?? requested.protocol}//${req.host}`);
};

export const makePublicHttp = (
  { allow = isPublicAddress, resolve = systemResolve }: PublicHttpOptions,
  headers: { readonly accept: string; readonly userAgent: string }
) => {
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
            headers: {
              accept: headers.accept,
              "user-agent": headers.userAgent,
            },
          },
          done
        )
        .on("error", fail);
    });

  const open = (
    url: URL,
    redirects = 0
  ): Effect.Effect<IncomingMessage, PublicFetchFailed> =>
    Effect.gen(function* () {
      const host = url.hostname.replace(/^\[|\]$/g, "");
      if (isIP(host) !== 0 && !allow(host)) {
        return yield* failed("private address");
      }
      const response = yield* Effect.tryPromise({
        try: (signal) => get(url, signal),
        catch: () => failed("fetch failed"),
      });
      if (!REDIRECTS.has(response.statusCode ?? 0)) {
        return response;
      }
      yield* discard(response);
      const next = imageUrl(header(response, "location") ?? "", url);
      if (Option.isNone(next) || redirects >= MAX_REDIRECTS) {
        return yield* failed("bad redirect");
      }
      return yield* open(next.value, redirects + 1);
    });

  const openScoped = (url: URL) =>
    Effect.uninterruptibleMask((restore) =>
      restore(open(url)).pipe(
        Effect.tap((response) => Effect.addFinalizer(() => discard(response)))
      )
    );

  return { open: openScoped };
};
