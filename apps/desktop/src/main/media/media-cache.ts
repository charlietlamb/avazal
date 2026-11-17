import { createHash } from "node:crypto";
import {
  mkdir,
  readdir,
  readFile,
  rename,
  rm,
  stat,
  utimes,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import { Option, Schema } from "effect";

const PRUNE_EVERY = 50;
const MAX_AGE = /(?:^|,)\s*max-age=(\d+)/;
const KEPT_HEADERS = [
  "cache-control",
  "content-disposition",
  "content-length",
  "content-security-policy",
  "content-type",
  "etag",
  "x-content-type-options",
] as const;

const Entry = Schema.Struct({
  expiresAt: Schema.Number,
  headers: Schema.Record({ key: Schema.String, value: Schema.String }),
});
type Entry = typeof Entry.Type;
const decodeEntry = Schema.decodeUnknownOption(Schema.parseJson(Entry));

export interface MediaCacheOptions {
  readonly dir: string;
  readonly maxBytes: number;
  readonly maxFileBytes: number;
  readonly now?: () => number;
}

const lifetimeOf = (response: Response) => {
  const control = response.headers.get("cache-control") ?? "";
  const seconds = Number(MAX_AGE.exec(control)?.[1] ?? 0);
  return control.includes("no-store") ? 0 : seconds * 1000;
};

/* Reads a body whole unless it grows past the cap, in which case it stops and keeps nothing. */
const readCapped = async (body: ReadableStream<Uint8Array>, cap: number) => {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (
    let chunk = await reader.read();
    !chunk.done;
    chunk = await reader.read()
  ) {
    size += chunk.value.byteLength;
    if (size > cap) {
      await reader.cancel();
      return null;
    }
    chunks.push(chunk.value);
  }
  return Buffer.concat(chunks);
};

/* Electron's HTTP cache skips app:// responses, so chat media would refetch on every launch without this. */
export const makeMediaCache = ({
  dir,
  maxBytes,
  maxFileBytes,
  now = Date.now,
}: MediaCacheOptions) => {
  const ready = mkdir(dir, { recursive: true });
  const paths = (key: string) => ({
    body: join(dir, `${key}.bin`),
    meta: join(dir, `${key}.json`),
  });

  const keyOf = (url: string, identity: string) =>
    createHash("sha256")
      .update(identity)
      .update("\0")
      .update(url)
      .digest("hex");

  const read = async (key: string): Promise<Response | null> => {
    await ready;
    const { body, meta } = paths(key);
    const entry = await readFile(meta, "utf8")
      .then((text) => Option.getOrNull(decodeEntry(text)))
      .catch(() => null);
    if (entry === null) {
      return null;
    }
    if (entry.expiresAt <= now()) {
      await Promise.all([rm(body, { force: true }), rm(meta, { force: true })]);
      return null;
    }
    const bytes = await readFile(body).catch(() => null);
    if (bytes === null) {
      return null;
    }
    const touched = new Date(now());
    await utimes(meta, touched, touched).catch(() => undefined);
    return new Response(bytes, { status: 200, headers: entry.headers });
  };

  const prune = async () => {
    const files = await readdir(dir).catch(() => []);
    const entries = await Promise.all(
      files
        .filter((name) => name.endsWith(".bin"))
        .map(async (name) => {
          const key = name.slice(0, -".bin".length);
          const [body, meta] = await Promise.all([
            stat(join(dir, name)).catch(() => null),
            stat(paths(key).meta).catch(() => null),
          ]);
          return {
            key,
            size: body?.size ?? 0,
            used: meta?.mtimeMs ?? 0,
          };
        })
    );
    let total = entries.reduce((sum, entry) => sum + entry.size, 0);
    for (const entry of entries.toSorted((a, b) => a.used - b.used)) {
      if (total <= maxBytes) {
        return;
      }
      const { body, meta } = paths(entry.key);
      await Promise.all([rm(meta, { force: true }), rm(body, { force: true })]);
      total -= entry.size;
    }
  };

  const store = async (
    key: string,
    response: Response,
    body: ReadableStream<Uint8Array>
  ) => {
    await ready;
    const target = paths(key);
    const partial = `${target.body}.${process.pid}.part`;
    const headers = Object.fromEntries(
      KEPT_HEADERS.flatMap((name) => {
        const value = response.headers.get(name);
        return value === null ? [] : [[name, value]];
      })
    );
    const entry: Entry = { expiresAt: now() + lifetimeOf(response), headers };
    try {
      const bytes = await readCapped(body, maxFileBytes);
      if (bytes === null) {
        return;
      }
      await writeFile(partial, bytes);
      await rename(partial, target.body);
      await writeFile(target.meta, JSON.stringify(entry));
    } catch {
      await rm(partial, { force: true });
    }
  };

  const cacheable = (response: Response) => {
    const length = Number(response.headers.get("content-length") ?? Number.NaN);
    return (
      response.status === 200 &&
      response.body !== null &&
      lifetimeOf(response) > 0 &&
      !(Number.isInteger(length) && length > maxFileBytes)
    );
  };

  let stored = 0;
  const pruneSometimes = () => {
    stored += 1;
    return stored % PRUNE_EVERY === 1 ? prune() : Promise.resolve();
  };

  /* Hands the renderer one branch of the body while the other is written to disk. */
  const keep = (key: string, response: Response): Response => {
    if (!cacheable(response) || response.body === null) {
      return response;
    }
    const [shown, saved] = response.body.tee();
    store(key, response, saved)
      .then(pruneSometimes)
      .catch(() => undefined);
    return new Response(shown, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    });
  };

  return { keep, keyOf, read };
};

export type MediaCache = ReturnType<typeof makeMediaCache>;
