import type { ScopeKeys } from "@avazal/crypto/scope-keys";
import { sealedText } from "@avazal/crypto/sealed-column";
import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import { Effect, Schema } from "effect";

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

export const sealIngestPayload = (
  keys: ScopeKeys,
  ref: IngestPayloadRef,
  rawBody: string
): Effect.Effect<string, IngestPayloadTooLarge> => {
  const sealed = Buffer.from(
    sealedText.seal(keys, payloadAad(ref), rawBody)
  ).toString("base64");
  return sealed.length > MAX_SEALED_PAYLOAD_BYTES
    ? Effect.fail(new IngestPayloadTooLarge({ bytes: sealed.length }))
    : Effect.succeed(sealed);
};

export const openIngestPayload = (
  keys: ScopeKeys,
  ref: IngestPayloadRef,
  sealedPayload: string
) =>
  sealedText.open(
    keys,
    payloadAad(ref),
    new Uint8Array(Buffer.from(sealedPayload, "base64"))
  );
