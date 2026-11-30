import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { OpenError } from "../errors";
import { KEY_ID_BYTES } from "../keys/data-keys/data-key-id";

const FORMAT_VERSION = 1;
export const ENVELOPE_KEY_ID_OFFSET = 1;
const NONCE_BYTES = 12;
const TAG_BYTES = 16;
const HEADER_BYTES = ENVELOPE_KEY_ID_OFFSET + KEY_ID_BYTES + NONCE_BYTES;
const ALGORITHM = "aes-256-gcm";

const asBuffer = (bytes: Uint8Array) =>
  Buffer.isBuffer(bytes)
    ? bytes
    : Buffer.from(bytes.buffer, bytes.byteOffset, bytes.length);

const associatedData = (header: Uint8Array, aad: string) => {
  const data = Buffer.allocUnsafe(header.length + Buffer.byteLength(aad));
  data.set(header);
  data.write(aad, header.length, "utf8");
  return data;
};

export const sealEnvelope = (
  contentKey: Buffer,
  keyId: Buffer,
  aad: string,
  plaintext: Uint8Array
): Uint8Array => {
  const nonce = randomBytes(NONCE_BYTES);
  const header = Buffer.concat([Buffer.of(FORMAT_VERSION), keyId, nonce]);
  const cipher = createCipheriv(ALGORITHM, contentKey, nonce, {
    authTagLength: TAG_BYTES,
  });
  cipher.setAAD(associatedData(header, aad));
  const body = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return new Uint8Array(Buffer.concat([header, body, cipher.getAuthTag()]));
};

export const envelopeKeyId = (sealed: Uint8Array): Buffer => {
  if (sealed.length < HEADER_BYTES + TAG_BYTES) {
    throw new OpenError({ reason: "sealed value is too short" });
  }
  if (sealed[0] !== FORMAT_VERSION) {
    throw new OpenError({ reason: `unknown format version ${sealed[0]}` });
  }
  return asBuffer(sealed).subarray(
    ENVELOPE_KEY_ID_OFFSET,
    ENVELOPE_KEY_ID_OFFSET + KEY_ID_BYTES
  );
};

export const openEnvelope = (
  contentKey: Buffer,
  aad: string,
  sealed: Uint8Array
): Uint8Array => {
  envelopeKeyId(sealed);
  const bytes = asBuffer(sealed);
  const header = bytes.subarray(0, HEADER_BYTES);
  const nonce = header.subarray(ENVELOPE_KEY_ID_OFFSET + KEY_ID_BYTES);
  const tag = bytes.subarray(bytes.length - TAG_BYTES);
  const body = bytes.subarray(HEADER_BYTES, bytes.length - TAG_BYTES);
  try {
    const decipher = createDecipheriv(ALGORITHM, contentKey, nonce, {
      authTagLength: TAG_BYTES,
    });
    decipher.setAAD(associatedData(header, aad));
    decipher.setAuthTag(tag);
    const opened = decipher.update(body);
    decipher.final();
    return new Uint8Array(opened.buffer, opened.byteOffset, opened.length);
  } catch {
    throw new OpenError({ reason: "authentication failed" });
  }
};
