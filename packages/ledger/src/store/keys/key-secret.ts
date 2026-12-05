import { createHash, randomBytes } from "node:crypto";
import { KEY_PREFIXES, type KeyKind } from "../../schema/keys";

const ID_WIDTH = 26;
const ID_BYTES = 16;
const SECRET_BYTES = 32;
const DISPLAY_PREFIX = 12;
const RADIX = 36;

const token = (bytes: number) =>
  BigInt(`0x${randomBytes(bytes).toString("hex")}`).toString(RADIX);

export const newKeyId = () => `key_${token(ID_BYTES).padStart(ID_WIDTH, "0")}`;

export const newSecret = (kind: KeyKind) =>
  `${KEY_PREFIXES[kind]}${token(SECRET_BYTES)}`;

export const hasKeyPrefix = (secret: string) =>
  Object.values(KEY_PREFIXES).some((prefix) => secret.startsWith(prefix));

export const displayPrefix = (secret: string) =>
  secret.slice(0, DISPLAY_PREFIX);

export const hashSecret = (secret: string) =>
  createHash("sha256").update(secret).digest();
