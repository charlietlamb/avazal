import { randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Data } from "effect";
import { app, safeStorage } from "electron";
import { missingFile } from "../media/missing-file";

class SecureStorageUnavailable extends Data.TaggedError(
  "SecureStorageUnavailable"
)<{ readonly message: string }> {}

const KEY_BYTES = 32;
const KEY_FILE = "device-cache.key";

interface KeyCipher {
  readonly available: () => boolean;
  readonly decrypt: (sealed: Buffer) => string;
  readonly encrypt: (key: string) => Buffer;
}

export const makeDeviceCacheKey = (file: () => string, cipher: KeyCipher) => {
  let key: Promise<string> | null = null;

  const readKey = () =>
    readFile(file())
      .then((sealed) => cipher.decrypt(sealed))
      .catch((error: unknown) => {
        if (!missingFile(error)) {
          console.error(`device cache key unreadable: ${String(error)}`);
        }
        return null;
      });

  const createKey = async () => {
    const created = randomBytes(KEY_BYTES).toString("base64");
    await writeFile(file(), cipher.encrypt(created), { mode: 0o600 });
    return created;
  };

  const load = async () => {
    if (!cipher.available()) {
      throw new SecureStorageUnavailable({
        message: "Secure storage is unavailable",
      });
    }
    return (await readKey()) ?? createKey();
  };

  return () => {
    key ??= load().catch((error: unknown) => {
      key = null;
      throw error;
    });
    return key;
  };
};

export const deviceCacheKey = makeDeviceCacheKey(
  () => join(app.getPath("userData"), KEY_FILE),
  {
    available: () => safeStorage.isEncryptionAvailable(),
    decrypt: (sealed) => safeStorage.decryptString(sealed),
    encrypt: (created) => safeStorage.encryptString(created),
  }
);
