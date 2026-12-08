import { createHash } from "node:crypto";
import {
  mkdir,
  readdir,
  readFile,
  rm,
  stat,
  utimes,
  writeFile,
} from "node:fs/promises";
import { join, relative } from "node:path";
import type babel from "@rolldown/plugin-babel";

const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const cachedCode = (json: string) => {
  try {
    const value: unknown = JSON.parse(json);
    if (
      typeof value === "object" &&
      value !== null &&
      "code" in value &&
      typeof value.code === "string" &&
      (!("map" in value) || value.map == null)
    ) {
      return { code: value.code };
    }
  } catch {
    return;
  }
};

const prune = async (dir: string) => {
  const cutoff = Date.now() - MAX_AGE_MS;
  const names = await readdir(dir).catch(() => []);
  await Promise.all(
    names.map(async (name) => {
      const file = join(dir, name);
      if ((await stat(file)).mtimeMs < cutoff) {
        await rm(file, { force: true });
      }
    })
  );
};

export const compilerCache = async (
  pending: ReturnType<typeof babel>,
  { dir, salt }: { dir: string; salt: string }
) => {
  const plugin = await pending;
  const { transform } = plugin;
  if (transform === undefined || typeof transform === "function") {
    return plugin;
  }
  const compile = transform.handler;
  await mkdir(dir, { recursive: true });
  await prune(dir);
  transform.handler = async function (code, id, ...rest) {
    const key = createHash("sha256")
      .update(`${salt}\0${relative(dir, id)}\0${code}`)
      .digest("hex");
    const file = join(dir, `${key}.json`);
    const cached = await readFile(file, "utf8").then(
      cachedCode,
      () => undefined
    );
    if (cached !== undefined) {
      const now = new Date();
      await utimes(file, now, now);
      return cached;
    }
    const result = await compile.call(this, code, id, ...rest);
    if (
      result &&
      typeof result === "object" &&
      typeof result.code === "string" &&
      result.map == null
    ) {
      await writeFile(file, JSON.stringify({ code: result.code }));
    }
    return result;
  };
  return plugin;
};
