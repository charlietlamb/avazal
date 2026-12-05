import { randomBytes } from "node:crypto";
import {
  closeSync,
  constants,
  fstatSync,
  fsyncSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  type Stats,
  writeSync,
} from "node:fs";
import { join, resolve, sep } from "node:path";

export class UnsafePrivatePath extends Error {}

const PRIVATE_ROOT = ".private";
const DIR_MODE = 0o700;
const FILE_MODE = 0o600;
const GROUP_AND_OTHERS = 0o100;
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

const ownerOnly = (stat: Stats) => stat.mode % GROUP_AND_OTHERS === 0;

const safeFile = (stat: Stats) =>
  stat.isFile() && ownedByMe(stat) && stat.nlink === 1 && ownerOnly(stat);

const refuseTarget = (path: string) => {
  const stat = statOf(path);
  if (stat !== undefined && !safeFile(stat)) {
    throw new UnsafePrivatePath(
      `${path} is a symlink, not a regular file, hard-linked, not owned by you, or readable by others`
    );
  }
  return stat !== undefined;
};

const walkDirs = (dir: string) => {
  const parts = resolve(dir).split(sep);
  const rootAt = parts.indexOf(PRIVATE_ROOT);
  if (rootAt === -1) {
    throw new UnsafePrivatePath(
      `${dir} is not inside a ${PRIVATE_ROOT} directory`
    );
  }
  return parts.slice(1).map((_, at) => ({
    path: parts.slice(0, at + 2).join(sep),
    private: at + 1 >= rootAt,
  }));
};

export const ensurePrivateDir = (dir: string) => {
  for (const { path, private: inside } of walkDirs(dir)) {
    if (statOf(path) === undefined) {
      mkdirSync(path, { mode: DIR_MODE });
    }
    const stat = lstatSync(path);
    if (!stat.isDirectory()) {
      throw new UnsafePrivatePath(`${path} is a symlink or not a directory`);
    }
    if (inside && !(ownedByMe(stat) && ownerOnly(stat))) {
      throw new UnsafePrivatePath(
        `${path} is not owned by you or is open to others; it must be 0700`
      );
    }
  }
  if (realpathSync(dir) !== resolve(dir)) {
    throw new UnsafePrivatePath(`${dir} resolves somewhere else`);
  }
  for (const name of readdirSync(dir).filter((entry) => TEMP.test(entry))) {
    const path = join(dir, name);
    if (lstatSync(path).isDirectory()) {
      throw new UnsafePrivatePath(`${path} is a directory`);
    }
    rmSync(path);
  }
  return dir;
};

export const existsPrivate = (dir: string, name: string) =>
  refuseTarget(join(dir, name));

export const readPrivate = (dir: string, name: string) => {
  ensurePrivateDir(dir);
  const path = join(dir, name);
  if (!refuseTarget(path)) {
    return;
  }
  const fd = openSync(path, constants.O_NOFOLLOW);
  try {
    if (!safeFile(fstatSync(fd))) {
      throw new UnsafePrivatePath(`${path} changed while opening`);
    }
    return readFileSync(fd, "utf8");
  } finally {
    closeSync(fd);
  }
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

export const appendPrivate = (dir: string, name: string, line: string) =>
  writePrivate(dir, name, `${readPrivate(dir, name) ?? ""}${line}`);
