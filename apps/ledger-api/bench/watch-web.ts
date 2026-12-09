import { Effect } from "effect";
import { SITE } from "../tests/support/harness-config";

const HOST = "127.0.0.1";
const LISTENING = /Listening on: (http:\/\/127\.0\.0\.1:\d+\/)\s/;

const listeningUrl = async (stdout: ReadableStream<Uint8Array>) => {
  const reader = stdout.getReader();
  const decoder = new TextDecoder();
  let output = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        throw new Error("Web server exited before announcing a listening URL");
      }
      output = (output + decoder.decode(value, { stream: true })).slice(-4096);
      const url = LISTENING.exec(output)?.[1];
      if (url) {
        return new URL(url).origin;
      }
    }
  } finally {
    reader.releaseLock();
  }
};

export const serveWatchWeb = (entry: string, upstream: string) =>
  Effect.gen(function* () {
    const child = yield* Effect.acquireRelease(
      Effect.sync(() =>
        Bun.spawn(["node", entry], {
          env: {
            HOST,
            PORT: "0",
            AUTH_SERVER_URL: upstream,
            AUTH_TRUSTED_ORIGINS: SITE,
            LEDGER_API_URL: upstream,
          },
          stderr: "inherit",
          stdout: "pipe",
        })
      ),
      (opened) =>
        Effect.promise(async () => {
          opened.kill();
          await opened.exited;
        })
    );
    return yield* Effect.tryPromise(() => listeningUrl(child.stdout)).pipe(
      Effect.timeout("6 seconds")
    );
  });
