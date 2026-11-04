import { randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { app, safeStorage } from "electron";

const KEY_BYTES = 32;
const KEY_FILE = "device-cache.key";

const keyPath = () => join(app.getPath("userData"), KEY_FILE);

const readKey = () =>
  readFile(keyPath())
    .then((sealed) => safeStorage.decryptString(sealed))
    .catch(() => null);

const createKey = async () => {
  const key = randomBytes(KEY_BYTES).toString("base64");
  await writeFile(keyPath(), safeStorage.encryptString(key), { mode: 0o600 });
  return key;
};

export const deviceCacheKey = async () => {
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error("Secure storage is unavailable");
  }
  return (await readKey()) ?? createKey();
};
