import { spawn } from "node:child_process";
import { once } from "node:events";

const FRAME = /frame=[1-9]\d*/;
const recordingInput =
  process.platform === "darwin"
    ? ["-f", "avfoundation", "-framerate", "15", "-i", "0:none"]
    : ["-f", "x11grab", "-framerate", "15", "-i", `${process.env.DISPLAY}`];

export async function recordNativeVideo(path: string) {
  const process = spawn(
    "ffmpeg",
    [
      "-hide_banner",
      "-loglevel",
      "error",
      ...recordingInput,
      "-progress",
      "pipe:1",
      "-y",
      path,
    ],
    { timeout: 60_000, killSignal: "SIGKILL" }
  );
  let errors = "";
  process.stderr.on("data", (data: Buffer) => {
    errors += data.toString();
  });
  const exited = once(process, "exit");
  try {
    await Promise.race([
      new Promise<void>((resolve) => {
        process.stdout.on("data", (data: Buffer) => {
          if (FRAME.test(data.toString())) {
            resolve();
          }
        });
      }),
      exited.then(() => {
        throw new Error(
          `Native recorder exited before its first frame: ${errors}`
        );
      }),
    ]);
  } catch (error) {
    process.kill("SIGKILL");
    throw error;
  }
  return async () => {
    process.stdin.write("q");
    const [code] = await exited;
    if (code !== 0) {
      throw new Error(`Native recording failed (${code}): ${errors}`);
    }
  };
}
