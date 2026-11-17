import { fileURLToPath } from "node:url";
import { Effect } from "effect";
import { makeFetch } from "../../src/app";
import { API_ORIGIN } from "../worker/worker-harness";

export const rpcClient = (secret: string) =>
  Effect.gen(function* () {
    const fetch = yield* makeFetch;
    return (path: string, body: unknown = {}) =>
      Effect.promise(async () => {
        const response = await fetch(
          new Request(`${API_ORIGIN}${path}`, {
            method: "POST",
            headers: {
              authorization: `Bearer ${secret}`,
              "content-type": "application/json",
              accept: "application/json, text/event-stream",
            },
            body: JSON.stringify(body),
          })
        );
        const text = await response.text();
        return {
          status: response.status,
          body: text === "" ? undefined : JSON.parse(text),
        };
      });
  });

export const mcpClient =
  (rpc: Effect.Effect.Success<ReturnType<typeof rpcClient>>) =>
  (name: string, args: unknown = {}) =>
    rpc("/mcp", {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name, arguments: args },
    });

export const cliClient = (secret: string) =>
  Effect.gen(function* () {
    const fetch = yield* makeFetch;
    const server = yield* Effect.acquireRelease(
      Effect.sync(() => Bun.serve({ port: 0, hostname: "127.0.0.1", fetch })),
      (running) => Effect.sync(() => running.stop(true))
    );
    return (operation: string, body: unknown = {}) =>
      Effect.promise(async () => {
        const child = Bun.spawn(
          [
            "bun",
            fileURLToPath(new URL("../../../cli/src/main.ts", import.meta.url)),
            operation,
            JSON.stringify(body),
          ],
          {
            env: {
              ...process.env,
              AVAZAL_API_KEY: secret,
              AVAZAL_URL: server.url.origin,
            },
            stdout: "pipe",
            stderr: "pipe",
          }
        );
        const [code, stdout, stderr] = await Promise.all([
          child.exited,
          new Response(child.stdout).text(),
          new Response(child.stderr).text(),
        ]);
        return {
          code,
          stderr,
          body: stdout.trim() === "" ? undefined : JSON.parse(stdout),
        };
      });
  });
