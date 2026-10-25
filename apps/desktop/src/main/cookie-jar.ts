import { readFile, writeFile } from "node:fs/promises";

interface StoredCookie {
  readonly expires: number | null;
  readonly value: string;
}

type Cookies = Record<string, StoredCookie>;

export interface Cipher {
  readonly available: () => Promise<boolean>;
  readonly decrypt: (data: Buffer) => Promise<string>;
  readonly encrypt: (text: string) => Promise<Buffer>;
}

const COOKIE_NAME = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;

const expiryOf = (attributes: readonly string[], now: number) => {
  for (const attribute of attributes) {
    const [rawKey, ...rest] = attribute.split("=");
    const key = rawKey?.trim().toLowerCase();
    const value = rest.join("=").trim();
    if (key === "max-age") {
      return now + Number(value) * 1000;
    }
    if (key === "expires") {
      const at = Date.parse(value);
      if (!Number.isNaN(at)) {
        return at;
      }
    }
  }
  return null;
};

export const applySetCookies = (
  cookies: Cookies,
  setCookies: readonly string[],
  now = Date.now()
): Cookies => {
  const next: Record<string, StoredCookie> = { ...cookies };
  for (const header of setCookies) {
    const [pair = "", ...attributes] = header.split(";");
    const split = pair.indexOf("=");
    const name = pair.slice(0, split).trim();
    const value = pair.slice(split + 1).trim();
    if (split < 1 || !COOKIE_NAME.test(name)) {
      continue;
    }
    const expires = expiryOf(attributes, now);
    if (value === "" || (expires !== null && expires <= now)) {
      delete next[name];
    } else {
      next[name] = { value, expires };
    }
  }
  return next;
};

export const cookieHeader = (cookies: Cookies, now = Date.now()) =>
  Object.entries(cookies)
    .filter(([, cookie]) => cookie.expires === null || cookie.expires > now)
    .map(([name, cookie]) => `${name}=${cookie.value}`)
    .join("; ");

const read = (file: string, cipher: Cipher): Promise<Cookies> =>
  readFile(file)
    .then(cipher.decrypt)
    .then((text) => JSON.parse(text) as Cookies)
    .catch(() => ({}));

export const openCookieJar = async (file: string, cipher: Cipher) => {
  const persistent = await cipher.available();
  let cookies = persistent ? await read(file, cipher) : {};
  let saving = Promise.resolve();
  const save = () => {
    if (!persistent) {
      return;
    }
    const snapshot = JSON.stringify(cookies);
    saving = saving
      .then(() => cipher.encrypt(snapshot))
      .then((data) => writeFile(file, data, { mode: 0o600 }))
      .catch(() => undefined);
  };
  return {
    header: () => cookieHeader(cookies),
    merge: (setCookies: readonly string[]) => {
      if (setCookies.length === 0) {
        return;
      }
      cookies = applySetCookies(cookies, setCookies);
      save();
    },
    clear: () => {
      cookies = {};
      save();
    },
    flushed: () => saving,
  };
};

export type CookieJar = Awaited<ReturnType<typeof openCookieJar>>;
