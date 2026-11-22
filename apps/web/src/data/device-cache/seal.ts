const IV_BYTES = 12;
const ALGORITHM = "AES-GCM";

export interface Sealed {
  readonly data: ArrayBuffer;
  readonly iv: Uint8Array<ArrayBuffer>;
}

const encode = (text: string) => new TextEncoder().encode(text);

export const sealText = async (key: CryptoKey, text: string, bound: string) => {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const data = await crypto.subtle.encrypt(
    { name: ALGORITHM, iv, additionalData: encode(bound) },
    key,
    encode(text)
  );
  return { data, iv } satisfies Sealed;
};

export const openText = async (key: CryptoKey, sealed: Sealed, bound: string) =>
  new TextDecoder().decode(
    await crypto.subtle.decrypt(
      { name: ALGORITHM, iv: sealed.iv, additionalData: encode(bound) },
      key,
      sealed.data
    )
  );

export const importKey = (raw: BufferSource) =>
  crypto.subtle.importKey("raw", raw, ALGORITHM, false, ["encrypt", "decrypt"]);

export const generateKey = () =>
  crypto.subtle.generateKey({ name: ALGORITHM, length: 256 }, false, [
    "encrypt",
    "decrypt",
  ]);
