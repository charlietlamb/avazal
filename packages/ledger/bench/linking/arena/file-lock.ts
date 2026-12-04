import {
  existsSync,
  mkdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname } from "node:path";

interface Holder {
  readonly at: number;
  readonly pid: number;
}

const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
};

const holderOf = (path: string): Holder | undefined => {
  try {
    return JSON.parse(readFileSync(path, "utf8")) as Holder;
  } catch {
    return;
  }
};

const create = (path: string) => {
  try {
    writeFileSync(path, JSON.stringify({ pid: process.pid, at: Date.now() }), {
      flag: "wx",
    });
    return true;
  } catch {
    return false;
  }
};

export const tryLock = (path: string, ttlMs: number) => {
  mkdirSync(dirname(path), { recursive: true });
  if (create(path)) {
    return true;
  }
  const holder = holderOf(path);
  const stale =
    holder !== undefined &&
    (!alive(holder.pid) || Date.now() - holder.at > ttlMs);
  if (stale && existsSync(path)) {
    unlinkSync(path);
    return create(path);
  }
  return false;
};

export const releaseLock = (path: string) => {
  if (holderOf(path)?.pid === process.pid) {
    unlinkSync(path);
  }
};
