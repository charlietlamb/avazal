import { randomBytes } from "node:crypto";
import {
  appendFileSync,
  chmodSync,
  closeSync,
  fsyncSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  type Stats,
  writeSync,
} from "node:fs";
import { join } from "node:path";

export class UnsafePrivatePath extends Error {}

const DIR_MODE = 0o700;
const FILE_MODE = 0o600;
const TEMP = /^\..+\.tmp$/u;
const TEMP_BYTES = 6;
const SIGNAL_EXIT = { SIGINT: 130, SIGTERM: 143 } as const;
const EXCLUSIVE = "wx";

const ownedByMe = (stat: Stats) =>
  process.getuid === undefined || stat.uid === process.getuid();

const statOf = (path: string) => {
  try {
    return lstatSync(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return;
    }
    throw error;
  }
};

const refuseTarget = (path: string) => {
  const stat = statOf(path);
  if (stat !== undefined && !(stat.isFile() && ownedByMe(stat))) {
    throw new UnsafePrivatePath(
      `${path} is a symlink, not a regular file, or not owned by you`
    );
  }
  return stat !== undefined;
};

export const ensurePrivateDir = (dir: string) => {
  mkdirSync(dir, { recursive: true, mode: DIR_MODE });
  const stat = lstatSync(dir);
  if (!(stat.isDirectory() && ownedByMe(stat))) {
    throw new UnsafePrivatePath(
      `${dir} is a symlink, not a directory, or not owned by you`
    );
  }
  chmodSync(dir, DIR_MODE);
  for (const name of readdirSync(dir).filter((entry) => TEMP.test(entry))) {
    const path = join(dir, name);
    if (refuseTarget(path)) {
      rmSync(path);
    }
  }
  return dir;
};

export const existsPrivate = (dir: string, name: string) =>
  refuseTarget(join(dir, name));

export const readPrivate = (dir: string, name: string) => {
  const path = join(dir, name);
  if (!refuseTarget(path)) {
    return;
  }
  chmodSync(path, FILE_MODE);
  return readFileSync(path, "utf8");
};

export interface WriteOptions {
  readonly accept?: (written: string) => boolean;
  readonly replace?: boolean;
}

export const writePrivate = (
  dir: string,
  name: string,
  content: string,
  { accept = () => true, replace = true }: WriteOptions = {}
) => {
  ensurePrivateDir(dir);
  const target = join(dir, name);
  if (refuseTarget(target) && !replace) {
    throw new UnsafePrivatePath(`${target} already exists; move it away first`);
  }
  const temp = join(
    dir,
    `.${name}.${randomBytes(TEMP_BYTES).toString("hex")}.tmp`
  );
  const cleanup = () => rmSync(temp, { force: true });
  const onSignal = (signal: keyof typeof SIGNAL_EXIT) => {
    cleanup();
    process.exit(SIGNAL_EXIT[signal]);
  };
  process.once("SIGINT", onSignal);
  process.once("SIGTERM", onSignal);
  try {
    const fd = openSync(temp, EXCLUSIVE, FILE_MODE);
    try {
      writeSync(fd, content);
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    if (!accept(readFileSync(temp, "utf8"))) {
      cleanup();
      return;
    }
    if (refuseTarget(target) && !replace) {
      throw new UnsafePrivatePath(`${target} appeared during the write`);
    }
    renameSync(temp, target);
    return target;
  } catch (error) {
    cleanup();
    throw error;
  } finally {
    process.off("SIGINT", onSignal);
    process.off("SIGTERM", onSignal);
  }
};

export const appendPrivate = (dir: string, name: string, line: string) => {
  ensurePrivateDir(dir);
  const target = join(dir, name);
  refuseTarget(target);
  appendFileSync(target, line, { mode: FILE_MODE });
};
