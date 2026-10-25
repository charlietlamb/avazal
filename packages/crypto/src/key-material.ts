import { hkdfSync } from "node:crypto";
import { Redacted } from "effect";
import { type DataKeyId, keyIdBytes } from "./data-key-id";

const SUBKEY_BYTES = 32;
const NO_SALT = Buffer.alloc(0);

export interface KeyMaterial {
  readonly content: Redacted.Redacted<Buffer>;
  readonly hashes: Map<string, number>;
  readonly id: DataKeyId;
  readonly idBytes: Buffer;
  readonly lookup: Redacted.Redacted<Buffer>;
  readonly search: Redacted.Redacted<Buffer>;
  readonly state: { live: boolean };
  readonly words: Map<string, readonly number[]>;
}

const subkey = (dataKey: Buffer, purpose: string) =>
  Redacted.make(
    Buffer.from(
      hkdfSync("sha256", dataKey, NO_SALT, `avazal/v1/${purpose}`, SUBKEY_BYTES)
    )
  );

export const deriveKeyMaterial = (
  id: DataKeyId,
  dataKey: Redacted.Redacted<Buffer>
): KeyMaterial => {
  const raw = Redacted.value(dataKey);
  const material: KeyMaterial = {
    id,
    idBytes: keyIdBytes(id),
    content: subkey(raw, "content"),
    search: subkey(raw, "search"),
    lookup: subkey(raw, "lookup"),
    hashes: new Map(),
    words: new Map(),
    state: { live: true },
  };
  raw.fill(0);
  Redacted.unsafeWipe(dataKey);
  return material;
};

export const wipeKeyMaterial = (material: KeyMaterial) => {
  material.state.live = false;
  material.hashes.clear();
  material.words.clear();
  for (const key of [material.content, material.search, material.lookup]) {
    Redacted.value(key).fill(0);
    Redacted.unsafeWipe(key);
  }
};

export const liveKey = (
  material: KeyMaterial,
  key: Redacted.Redacted<Buffer>,
  evicted: () => Error
): Buffer => {
  if (!material.state.live) {
    throw evicted();
  }
  return Redacted.value(key);
};
