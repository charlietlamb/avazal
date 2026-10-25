import { keyIdFromBytes } from "./data-key-id";
import { envelopeKeyId, openEnvelope, sealEnvelope } from "./envelope";
import { KeyDestroyed, OpenError, SealError } from "./errors";
import { type KeyMaterial, liveKey } from "./key-material";
import type { KeyScope } from "./scope";

export interface SealBudget {
  remaining: number;
}

export interface ScopeKeys {
  readonly budget: SealBudget;
  readonly current: KeyMaterial;
  readonly destroyed: ReadonlySet<string>;
  readonly live: readonly KeyMaterial[];
  readonly scope: KeyScope;
}

const evictedForSeal = () =>
  new SealError({ reason: "key material was evicted" });
const evictedForOpen = () =>
  new OpenError({ reason: "key material was evicted" });

export const sealBytes = (
  keys: ScopeKeys,
  aad: string,
  plaintext: Uint8Array
): Uint8Array => {
  const contentKey = liveKey(
    keys.current,
    keys.current.content,
    evictedForSeal
  );
  keys.budget.remaining -= 1;
  return sealEnvelope(contentKey, keys.current.idBytes, aad, plaintext);
};

export const sealingKeyOf = (
  keys: ScopeKeys,
  sealed: Uint8Array
): KeyMaterial => {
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
  return openEnvelope(
    liveKey(material, material.content, evictedForOpen),
    aad,
    sealed
  );
};
