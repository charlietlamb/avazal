import { type ExecFileException, execFile } from "node:child_process";
import { delimiter, join } from "node:path";

export interface CliResult {
  readonly code: number;
  readonly stderr: string;
  readonly stdout: string;
}

export type RunCli = (
  command: string,
  args: readonly string[],
  cwd?: string
) => Promise<CliResult>;

const TIMEOUT_MS = 5 * 60 * 1000;
const MAX_OUTPUT = 4 * 1024 * 1024;
const INSTALL_DIRS = ["/opt/homebrew/bin", "/usr/local/bin"];

export const cliPath = (home: string, path = "") =>
  [...path.split(delimiter), join(home, ".local", "bin"), ...INSTALL_DIRS]
    .filter((dir, index, all) => dir !== "" && all.indexOf(dir) === index)
    .join(delimiter);

const exitCode = (error: ExecFileException | null) => {
  if (error === null) {
    return 0;
  }
  return typeof error.code === "number" ? error.code : -1;
};

export const makeRunCli =
  (env: NodeJS.ProcessEnv): RunCli =>
  (command, args, cwd) =>
    new Promise((resolve) => {
      execFile(
        command,
        [...args],
        { cwd, env, timeout: TIMEOUT_MS, maxBuffer: MAX_OUTPUT },
        (error, stdout, stderr) =>
          resolve({ code: exitCode(error), stdout, stderr })
      );
    });
