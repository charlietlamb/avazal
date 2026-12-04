import { createHmac, timingSafeEqual } from "node:crypto";
import { text } from "@avazal/ledger/event";
import { HttpApiError, HttpServerRequest } from "@effect/platform";
import { Clock, Data, Effect, Redacted, Schema, Stream } from "effect";

const maxBodyBytes = 128 * 1024;
const toleranceSeconds = 300;
const v1Signature = /^v1,([A-Za-z0-9+/]{43}=)$/;

const decodeSignature = Schema.decodeUnknown(
  Schema.Struct({
    id: text(200).pipe(Schema.pattern(/^[\w:-]+$/)),
    timestamp: Schema.String.pipe(Schema.pattern(/^[1-9]\d{0,11}$/)),
    signatures: text(1024),
  })
);

export class ScenarioWebhookBodyTooLarge extends Data.TaggedError(
  "ScenarioWebhookBodyTooLarge"
)<{}> {}

const readBody = (request: Request) =>
  Effect.gen(function* () {
    const chunks: Uint8Array[] = [];
    const bytes = yield* HttpServerRequest.fromWeb(request).stream.pipe(
      Stream.runFoldWhile(
        0,
        (length) => length <= maxBodyBytes,
        (length, chunk) => {
          const next = length + chunk.byteLength;
          if (next <= maxBodyBytes) {
            chunks.push(chunk);
          }
          return next;
        }
      ),
      Effect.mapError(() => new HttpApiError.BadRequest())
    );
    return bytes <= maxBodyBytes
      ? Buffer.concat(chunks, bytes)
      : yield* new ScenarioWebhookBodyTooLarge();
  });

export const readSignedScenarioWebhook = (
  request: Request,
  secret: Redacted.Redacted<Uint8Array>
) =>
  Effect.gen(function* () {
    const { id, timestamp, signatures } = yield* decodeSignature({
      id: request.headers.get("webhook-id"),
      timestamp: request.headers.get("webhook-timestamp"),
      signatures: request.headers.get("webhook-signature"),
    }).pipe(Effect.mapError(() => new HttpApiError.Unauthorized()));
    const now = yield* Clock.currentTimeMillis;
    if (
      Math.abs(Math.floor(now / 1000) - Number(timestamp)) > toleranceSeconds
    ) {
      return yield* new HttpApiError.Unauthorized();
    }

    const body = yield* readBody(request);
    const expected = createHmac("sha256", Redacted.value(secret))
      .update(`${id}.${timestamp}.`)
      .update(body)
      .digest();
    const verified = signatures.split(" ").some((signature) => {
      const encoded = v1Signature.exec(signature)?.[1];
      return (
        encoded !== undefined &&
        timingSafeEqual(Buffer.from(encoded, "base64"), expected)
      );
    });

    return verified ? body : yield* new HttpApiError.Unauthorized();
  });
