import { createHmac, timingSafeEqual } from "node:crypto";
import { HttpApiError, type HttpServerRequest } from "@effect/platform";
import { Effect, Stream } from "effect";

const HEX_SHA256 = /^[0-9a-f]{64}$/;

export const hmacSha256Matches = (
  secret: string,
  body: Uint8Array,
  hex: string | undefined
) =>
  hex !== undefined &&
  HEX_SHA256.test(hex) &&
  timingSafeEqual(
    Buffer.from(hex, "hex"),
    createHmac("sha256", secret).update(body).digest()
  );

export const readBody = (
  request: HttpServerRequest.HttpServerRequest,
  maxBytes: number
) =>
  Effect.gen(function* () {
    const chunks: Uint8Array[] = [];
    const length = yield* request.stream.pipe(
      Stream.runFoldWhile(
        0,
        (length) => length <= maxBytes,
        (length, chunk) => {
          const next = length + chunk.byteLength;
          if (next <= maxBytes) {
            chunks.push(chunk);
          }
          return next;
        }
      ),
      Effect.mapError(() => new HttpApiError.BadRequest())
    );
    return length <= maxBytes
      ? Buffer.concat(chunks, length)
      : yield* new HttpApiError.BadRequest();
  });
