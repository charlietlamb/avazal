import { KeyDestroyed, OpenError } from "../errors";
import { keyIdFromBytes } from "../keys/data-keys/data-key-id";
import { type KeyMaterial, liveKey } from "../keys/key-material";
import { envelopeKeyId, openEnvelope, sealEnvelope } from "../sealing/envelope";
import type { KeyScope } from "./scope";

export interface SealCounter {
  pending: number;
}

export interface ScopeKeys {
  readonly current: KeyMaterial;
  readonly destroyed: ReadonlySet<string>;
  readonly live: readonly KeyMaterial[];
  readonly scope: KeyScope;
  readonly seals: SealCounter;
}

export const sealBytes = (
  keys: ScopeKeys,
  aad: string,
  plaintext: Uint8Array
): Uint8Array => {
  const contentKey = liveKey(keys.current, keys.current.content, "seal");
  keys.seals.pending += 1;
  return sealEnvelope(contentKey, keys.current.idBytes, aad, plaintext);
};

const sealingKeyOf = (keys: ScopeKeys, sealed: Uint8Array): KeyMaterial => {
  const idBytes = envelopeKeyId(sealed);
  const material = keys.live.find((key) => key.idBytes.equals(idBytes));
  if (material !== undefined) {
    return material;
  }
  const id = keyIdFromBytes(idBytes);
  if (keys.destroyed.has(id)) {
    throw new KeyDestroyed({ keyId: id });
  }
  throw new OpenError({ reason: `key ${id} is not a key of ${keys.scope}` });
};

export const openBytes = (
  keys: ScopeKeys,
  aad: string,
  sealed: Uint8Array
): Uint8Array => {
  const material = sealingKeyOf(keys, sealed);
  return openEnvelope(liveKey(material, material.content, "open"), aad, sealed);
};
