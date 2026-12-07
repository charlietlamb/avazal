import { randomBytes } from "node:crypto";
import { Effect, Layer, Redacted } from "effect";
import { KeyUnavailable } from "../errors";
import { openEnvelope, sealEnvelope } from "../sealing/envelope";
import { KEY_ID_BYTES } from "./data-keys/data-key-id";
import { KeyProvider } from "./key-provider";

const DATA_KEY_BYTES = 32;
const MASTER_KEY_ID = "memory";
const MASTER_ID_BYTES = Buffer.alloc(KEY_ID_BYTES);

export const memoryKeyProvider = (master: Buffer) =>
  Layer.succeed(
    KeyProvider,
    KeyProvider.of({
      generate: (scope) =>
        Effect.sync(() => {
          const plaintext = randomBytes(DATA_KEY_BYTES);
          return {
            masterKeyId: MASTER_KEY_ID,
            wrapped: sealEnvelope(master, MASTER_ID_BYTES, scope, plaintext),
            plaintext: Redacted.make(plaintext),
          };
        }),
      unwrap: (scope, _masterKeyId, wrapped) =>
        Effect.try({
          try: () =>
            Redacted.make(Buffer.from(openEnvelope(master, scope, wrapped))),
          catch: (cause) =>
            new KeyUnavailable({ reason: "memory unwrap failed", cause }),
        }),
    })
  );

export const MemoryKeyProviderLive = Layer.unwrapEffect(
  Effect.sync(() => memoryKeyProvider(randomBytes(DATA_KEY_BYTES)))
);
