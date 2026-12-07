import { Headers, HttpServerRequest } from "@effect/platform";
import { Chunk, Effect, Option, Stream } from "effect";

export const MAX_BODY_BYTES = 1024 * 1024;

const sourceUrl = (request: HttpServerRequest.HttpServerRequest) =>
  request.source instanceof Request
    ? request.source.url
    : Option.match(HttpServerRequest.toURL(request), {
        onNone: () => `http://localhost${request.url}`,
        onSome: (url) => url.href,
      });

export const boundedText = (request: HttpServerRequest.HttpServerRequest) =>
  request.stream.pipe(
    Stream.runFoldWhile(
      { bytes: 0, chunks: Chunk.empty<Uint8Array>() },
      ({ bytes }) => bytes <= MAX_BODY_BYTES,
      ({ bytes, chunks }, chunk) => ({
        bytes: bytes + chunk.length,
        chunks: Chunk.append(chunks, chunk),
      })
    ),
    Effect.map(({ bytes, chunks }) =>
      bytes > MAX_BODY_BYTES
        ? Option.none()
        : Option.some(Buffer.concat(Chunk.toArray(chunks)).toString("utf8"))
    ),
    Effect.orElseSucceed(() => Option.some(""))
  );

export const withText = (
  request: HttpServerRequest.HttpServerRequest,
  text: string
) =>
  HttpServerRequest.fromWeb(
    new Request(sourceUrl(request), {
      method: request.method,
      headers: Headers.remove(request.headers, [
        "content-length",
        "transfer-encoding",
      ]),
      body: text,
    })
  ).modify({ url: request.url });
