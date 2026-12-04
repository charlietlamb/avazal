import {
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname } from "node:path";

interface Holder {
  readonly at: number;
  readonly pid: number;
  readonly released?: true;
}

const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
};

const generations = (path: string) => {
  const prefix = `${basename(path)}.`;
  return readdirSync(dirname(path))
    .filter((name) => name.startsWith(prefix))
    .map((name) => Number(name.slice(prefix.length)))
    .filter(Number.isSafeInteger)
    .sort((a, b) => a - b);
};

const fileOf = (path: string, generation: number) => `${path}.${generation}`;

const holderOf = (file: string): Holder | undefined => {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as Holder;
  } catch {
    return;
  }
};

const free = (file: string, ttlMs: number) => {
  const holder = holderOf(file);
  if (holder === undefined) {
    try {
      return Date.now() - statSync(file).mtimeMs > ttlMs;
    } catch {
      return false;
    }
  }
  return (
    holder.released === true ||
    !alive(holder.pid) ||
    Date.now() - holder.at > ttlMs
  );
};

const claim = (file: string) => {
  try {
    writeFileSync(file, JSON.stringify({ pid: process.pid, at: Date.now() }), {
      flag: "wx",
    });
    return true;
  } catch {
    return false;
  }
};

const held = new Map<string, number>();

export const tryLock = (path: string, ttlMs: number) => {
  mkdirSync(dirname(path), { recursive: true });
  const all = generations(path);
  const current = all.at(-1);
  if (current !== undefined && !free(fileOf(path, current), ttlMs)) {
    return false;
  }
  const next = (current ?? 0) + 1;
  if (!claim(fileOf(path, next))) {
    return false;
  }
  if ((generations(path).at(-1) ?? next) > next) {
    unlinkSync(fileOf(path, next));
    return false;
  }
  held.set(path, next);
  for (const old of all) {
    rmSync(fileOf(path, old), { force: true });
  }
  return true;
};

export const releaseLock = (path: string) => {
  const generation = held.get(path);
  if (generation === undefined) {
    return;
  }
  held.delete(path);
  writeFileSync(
    fileOf(path, generation),
    JSON.stringify({ pid: process.pid, at: Date.now(), released: true })
  );
};
