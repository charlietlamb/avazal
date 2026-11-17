import { expect, test } from "bun:test";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { detect } from "./detect";
import { openFolders } from "./folders";
import { withRepo } from "./test-repo";

const cipher = {
  available: async () => true,
  encrypt: async (text: string) => Buffer.from(text),
  decrypt: async (data: Buffer) => data.toString(),
};

test("persists stable device ids and only explicitly shared git roots per member", () =>
  withRepo(async (root) => {
    const file = join(root, "settings.bin");
    const store = await openFolders(file, cipher);
    const first = await store.device("org:alice");
    expect(store.list("org:alice")).toEqual([]);
    await store.device("org:bob");
    expect(await store.device("org:bob")).not.toBe(first);
    await mkdir(join(root, "child"));
    await store.add("org:alice", join(root, "child"));
    await store.add("org:alice", root);
    expect(store.list("org:alice")).toHaveLength(1);
    expect(store.list("org:bob")).toEqual([]);
    const reopened = await openFolders(file, cipher);
    expect(await reopened.device("org:alice")).toBe(first);
    expect(reopened.list("org:alice")[0]?.path).toBe(root);
    const folder = reopened.list("org:alice")[0];
    if (folder === undefined) {
      throw new Error("Missing shared folder");
    }
    await reopened.remove("org:alice", folder.id);
    expect(reopened.list("org:alice")).toEqual([]);
  }));

test("rejects non-git folders and refuses insecure persistence", () =>
  withRepo(async (root) => {
    const store = await openFolders(join(root, "settings.bin"), cipher);
    await store.device("org:alice");
    await expect(store.add("org:alice", "/")).rejects.toThrow();
    expect(store.list("org:alice")).toEqual([]);
    const insecure = await openFolders(join(root, "insecure.bin"), {
      ...cipher,
      available: async () => false,
    });
    await expect(insecure.device("org:alice")).rejects.toThrow(
      "secure storage"
    );
  }));

test("detects executable CLIs only from the supplied PATH", () =>
  withRepo(async (root) => {
    await writeFile(join(root, "claude"), "#!/bin/sh\nexit 0\n", {
      mode: 0o700,
    });
    await writeFile(join(root, "codex"), "not executable", { mode: 0o600 });
    expect((await detect(root)).agents).toEqual([
      {
        harness: "claude",
        label: "Claude Code",
        command: join(root, "claude"),
      },
    ]);
    expect((await detect("")).agents).toEqual([]);
    expect((await detect(join(root, "missing"))).agents).toEqual([]);
  }));
