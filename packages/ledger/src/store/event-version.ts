import { createHash } from "node:crypto";

const HASHED_ID_LENGTH = 26;
const LINK_KEY_BYTES = 16;

const canonical = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(canonical);
  }
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, entry]) => entry !== undefined)
        .toSorted(([left], [right]) => (left < right ? -1 : 1))
        .map(([key, entry]) => [key, canonical(entry)])
    );
  }
  return value;
};

const sha256 = (...parts: readonly unknown[]) =>
  createHash("sha256")
    .update(JSON.stringify(canonical(parts)))
    .digest();

export const versionHash = (event: unknown): Buffer => sha256(event);

export const hashedId = (prefix: string, ...parts: readonly unknown[]) =>
  `${prefix}_${BigInt(`0x${sha256(...parts).toString("hex")}`)
    .toString(36)
    .padStart(HASHED_ID_LENGTH, "0")
    .slice(0, HASHED_ID_LENGTH)}`;

export const eventIdOf = (orgId: string, logicalId: string, version: Buffer) =>
  hashedId("evt", orgId, logicalId, version.toString("hex"));

export const logicalIdOf = (
  sourceId: string,
  idempotencyKey: string | undefined,
  event: unknown
) =>
  `${sourceId}:${idempotencyKey ?? hashedId("key", event).slice("key_".length)}`;

export const linkKey = (from: string, to: string, rel: string): Buffer =>
  sha256(from, to, rel).subarray(0, LINK_KEY_BYTES);

export const evidenceHash = (evidence: unknown): Buffer => sha256(evidence);
