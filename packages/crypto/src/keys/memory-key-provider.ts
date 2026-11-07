import { randomBytes } from "node:crypto";
import { Effect, Layer, Redacted } from "effect";
import { KeyUnavailable } from "../errors";
import { openEnvelope, sealEnvelope } from "../sealing/envelope";
import { KEY_ID_BYTES } from "./data-keys/data-key-id";
import { KeyProvider } from "./key-provider";

const DATA_KEY_BYTES = 32;
const MASTER_KEY_ID = "memory";
const MASTER_ID_BYTES = Buffer.alloc(KEY_ID_BYTES);

export const MemoryKeyProviderLive = Layer.sync(KeyProvider, () => {
  const master = randomBytes(DATA_KEY_BYTES);
  return KeyProvider.of({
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
  });
});
