import type { ChildProcess } from "node:child_process";
import type { Readable } from "node:stream";

const drain = (stream: Readable | null) =>
  new Promise<void>((resolve) => {
    if (stream === null || stream.readableEnded || stream.destroyed) {
      resolve();
      return;
    }
    const done = () => {
      clearTimeout(timer);
      stream.off("end", done);
      stream.off("close", done);
      resolve();
    };
    const timer = setTimeout(done, 250);
    stream.once("end", done);
    stream.once("close", done);
  });

export const agentProcess = (child: ChildProcess) => {
  let killTimer: ReturnType<typeof setTimeout> | undefined;
  const kill = (kind: NodeJS.Signals) => {
    try {
      if (process.platform !== "win32" && child.pid !== undefined) {
        process.kill(-child.pid, kind);
      } else {
        child.kill(kind);
      }
    } catch {
      return;
    }
  };
  const terminate = () => {
    kill("SIGTERM");
    killTimer ??= setTimeout(() => kill("SIGKILL"), 2000);
    killTimer.unref();
  };
  const exited = new Promise<number | null>((resolve) => {
    child.once("exit", resolve);
    child.once("error", () => resolve(null));
  }).then(async (code) => {
    await drain(child.stdout);
    return code;
  });
  const dispose = () => {
    kill("SIGKILL");
    clearTimeout(killTimer);
    child.stdout?.destroy();
    child.stderr?.destroy();
  };
  return { exited, terminate, dispose };
};
