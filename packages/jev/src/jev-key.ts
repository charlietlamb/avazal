import { createHash } from "node:crypto";
import { Redacted } from "effect";

const VISIBLE = 4;

export const keyPrefixOf = (apiKey: Redacted.Redacted<string>) => {
  const key = Redacted.value(apiKey);
  return key.length > VISIBLE * 4 ? key.slice(0, VISIBLE) : null;
};

export const keyIdOf = (apiKey: Redacted.Redacted<string>) => {
  const fingerprint = `sha256:${createHash("sha256").update(Redacted.value(apiKey)).digest("hex").slice(0, 12)}`;
  const prefix = keyPrefixOf(apiKey);
  return prefix === null ? fingerprint : `${prefix}… ${fingerprint}`;
};
