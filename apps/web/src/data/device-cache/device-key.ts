import { generateKey, importKey } from "@/data/device-cache/seal";
import { readEntry, writeEntry } from "@/data/device-cache/store";
import { desktop } from "@/lib/desktop/desktop";

const WEB_KEY = "key";

const fromBase64 = (text: string) =>
  Uint8Array.from(atob(text), (character) => character.charCodeAt(0));

const desktopKey = async () =>
  importKey(fromBase64(await (desktop?.read("deviceCacheKey") ?? "")));

const webKey = async () => {
  const stored = await readEntry<CryptoKey>(WEB_KEY);
  if (stored !== undefined) {
    return stored;
  }
  const created = await generateKey();
  await writeEntry(WEB_KEY, created);
  return created;
};

let key: Promise<CryptoKey | null> | null = null;

export const deviceKey = () => {
  key ??= (desktop === null ? webKey() : desktopKey()).catch(() => null);
  return key;
};

export const forgetDeviceKey = () => {
  key = null;
};
