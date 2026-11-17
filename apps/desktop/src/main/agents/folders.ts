import { randomUUID } from "node:crypto";
import { readFile, realpath, rename, writeFile } from "node:fs/promises";
import { basename } from "node:path";
import { AgentDeviceId } from "@avazal/schema/agents/device-id";
import { Schema } from "effect";
import type { Cipher } from "../auth/cookie-jar";
import { missingFile } from "../media/missing-file";
import { exec } from "./detect";

const Folder = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
  path: Schema.String,
});
const Entry = Schema.Struct({
  id: AgentDeviceId,
  folders: Schema.Array(Folder),
});
const Stored = Schema.Record({ key: Schema.String, value: Entry });
type Stored = typeof Stored.Type;
const decode = Schema.decodeUnknownSync(Schema.parseJson(Stored));

export const openFolders = async (file: string, cipher: Cipher) => {
  const persistent = await cipher.available();
  let stored: Stored = persistent
    ? await readFile(file)
        .then(cipher.decrypt)
        .then(decode)
        .catch((error: unknown) => {
          if (missingFile(error)) {
            return {};
          }
          throw error;
        })
    : {};
  let saving = Promise.resolve();
  const update = (change: (current: Stored) => Stored) => {
    const next = saving.then(async () => {
      if (!persistent) {
        throw new Error("Enable secure storage before sharing folders.");
      }
      const changed = change(stored);
      await writeFile(
        `${file}.tmp`,
        await cipher.encrypt(JSON.stringify(changed)),
        { mode: 0o600 }
      );
      await rename(`${file}.tmp`, file);
      stored = changed;
    });
    saving = next.catch(() => undefined);
    return next;
  };
  const entry = (scope: string) => stored[scope];
  return {
    device: async (scope: string) => {
      await update((current) =>
        current[scope] === undefined
          ? {
              ...current,
              [scope]: {
                id: AgentDeviceId.make(`adev_${randomUUID()}`),
                folders: [],
              },
            }
          : current
      );
      const found = entry(scope);
      if (found === undefined) {
        throw new Error("Device settings were not saved.");
      }
      return found.id;
    },
    list: (scope: string) => entry(scope)?.folders ?? [],
    add: async (scope: string, selected: string) => {
      const path = await realpath(selected);
      const { stdout } = await exec(
        "git",
        ["-C", path, "rev-parse", "--show-toplevel"],
        { timeout: 5000 }
      );
      const root = await realpath(stdout.trim());
      await update((current) => {
        const found = current[scope];
        if (found === undefined) {
          throw new Error("Sign in before sharing folders.");
        }
        if (found.folders.some((folder) => folder.path === root)) {
          return current;
        }
        return {
          ...current,
          [scope]: {
            ...found,
            folders: [
              ...found.folders,
              { id: randomUUID(), label: basename(root), path: root },
            ],
          },
        };
      });
    },
    remove: (scope: string, id: string) =>
      update((current) => {
        const found = current[scope];
        return found === undefined
          ? current
          : {
              ...current,
              [scope]: {
                ...found,
                folders: found.folders.filter((folder) => folder.id !== id),
              },
            };
      }),
  };
};
export type FolderStore = Awaited<ReturnType<typeof openFolders>>;
