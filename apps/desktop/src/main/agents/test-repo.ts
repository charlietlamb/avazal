import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { exec } from "./detect";

export const withRepo = async (test: (root: string) => Promise<void>) => {
  const root = await mkdtemp(join(tmpdir(), "avazal-device-test-"));
  try {
    await exec("git", ["init", root]);
    await exec("git", [
      "-C",
      root,
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.test",
      "commit",
      "--allow-empty",
      "-m",
      "Initial",
    ]);
    await test(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
};
