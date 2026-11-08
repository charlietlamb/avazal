import { chatScope } from "@avazal/crypto/scopes/scope";
import { Cipher } from "@avazal/crypto/sealing/cipher";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { Effect, Option, Schema } from "effect";

const SQS_MAX_BODY_BYTES = 262_144;
const JOB_ENVELOPE_BYTES = 2048;
export const MAX_SEALED_PAYLOAD_BYTES = SQS_MAX_BODY_BYTES - JOB_ENVELOPE_BYTES;

export class IngestPayloadTooLarge extends Schema.TaggedError<IngestPayloadTooLarge>()(
  "IngestPayloadTooLarge",
  { bytes: Schema.Number }
) {}

export interface IngestPayloadRef {
  readonly deliveryId: string;
  readonly workspaceId: ChatWorkspaceId;
}

const payloadAad = (ref: IngestPayloadRef) =>
  `chat_jobs:payload:${ref.workspaceId}/${ref.deliveryId}`;

export const ingestPayloads = Effect.map(Cipher, (cipher) => ({
  seal: (ref: IngestPayloadRef, rawBody: string) =>
    cipher
      .seal(
        chatScope(ref.workspaceId),
        payloadAad(ref),
        new TextEncoder().encode(rawBody)
      )
      .pipe(
        Effect.orDie,
        Effect.map((sealed) => Buffer.from(sealed).toString("base64")),
        Effect.filterOrFail(
          (sealed) => sealed.length <= MAX_SEALED_PAYLOAD_BYTES,
          (sealed) => new IngestPayloadTooLarge({ bytes: sealed.length })
        )
      ),
  open: (ref: IngestPayloadRef, sealedPayload: string) =>
    cipher
      .open(
        payloadAad(ref),
        new Uint8Array(Buffer.from(sealedPayload, "base64"))
      )
      .pipe(
        Effect.map((bytes) => Option.some(new TextDecoder().decode(bytes))),
        Effect.catchTag("KeyDestroyed", () =>
          Effect.succeed(Option.none<string>())
        ),
        Effect.orDie
      ),
}));
