import { hkdfSync } from "node:crypto";
import { Redacted } from "effect";
import { OpenError, SealError } from "../errors";
import { type DataKeyId, keyIdBytes } from "./data-keys/data-key-id";

const SUBKEY_BYTES = 32;
const NO_SALT = Buffer.alloc(0);

export interface KeyMaterial {
  readonly content: Redacted.Redacted<Buffer>;
  readonly id: DataKeyId;
  readonly idBytes: Buffer;
  readonly lookup: Redacted.Redacted<Buffer>;
  readonly search: Redacted.Redacted<Buffer>;
  readonly state: { live: boolean };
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
    state: { live: true },
  };
  raw.fill(0);
  Redacted.unsafeWipe(dataKey);
  return material;
};

export const wipeKeyMaterial = (material: KeyMaterial) => {
  material.state.live = false;
  for (const key of [material.content, material.search, material.lookup]) {
    Redacted.value(key).fill(0);
    Redacted.unsafeWipe(key);
  }
};

export type KeyUse = "seal" | "open";

const EVICTED = "key material was evicted";

export const liveKey = (
  material: KeyMaterial,
  key: Redacted.Redacted<Buffer>,
  use: KeyUse
): Buffer => {
  if (!material.state.live) {
    throw use === "seal"
      ? new SealError({ reason: EVICTED })
      : new OpenError({ reason: EVICTED });
  }
  return Redacted.value(key);
};
