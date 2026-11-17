import { execFile } from "node:child_process";
import { constants } from "node:fs";
import { access } from "node:fs/promises";
import { delimiter, join } from "node:path";
import { promisify } from "node:util";
import type { DeviceHarness } from "@avazal/schema/agents/devices";

export const exec = promisify(execFile);

const loginPath = () => {
  if (process.platform === "win32") {
    return Promise.resolve(process.env.PATH ?? "");
  }
  return exec(
    process.env.SHELL || "/bin/sh",
    ["-ilc", 'printf "\\nAVAZAL_PATH=%s\\n" "$PATH"'],
    { timeout: 5000 }
  )
    .then(
      ({ stdout }) =>
        stdout
          .split("\n")
          .find((line) => line.startsWith("AVAZAL_PATH="))
          ?.slice("AVAZAL_PATH=".length) ??
        process.env.PATH ??
        ""
    )
    .catch(() => process.env.PATH ?? "");
};

export const detect = async (fromPath?: string) => {
  const path = fromPath ?? (await loginPath());
  const agents: { harness: DeviceHarness; label: string; command: string }[] =
    [];
  for (const [harness, label] of [
    ["claude", "Claude Code"],
    ["codex", "Codex"],
  ] as const) {
    for (const directory of path.split(delimiter).filter(Boolean)) {
      const command = join(
        directory,
        process.platform === "win32" ? `${harness}.exe` : harness
      );
      if (
        await access(command, constants.X_OK).then(
          () => true,
          () => false
        )
      ) {
        agents.push({ harness, label, command });
        break;
      }
    }
  }
  return { agents, path };
};
