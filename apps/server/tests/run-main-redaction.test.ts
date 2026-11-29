import { expect, test } from "bun:test";

const program = `
import { RedactedLoggerLive } from "@avazal/crypto/log-redaction";
import { Effect } from "effect";
import { runServer } from "./src/run-main";

runServer(
  Effect.logInfo("mail sent").pipe(
    Effect.annotateLogs({
      from: "canary-from@example.com",
      to: "canary-to@example.com",
      messageId: "mmsg_1",
    }),
    Effect.provide(RedactedLoggerLive)
  )
);
`;

test("the server entry point emits each log line once, redacted", async () => {
  const run = Bun.spawn(["bun", "-e", program], {
    cwd: `${import.meta.dir}/..`,
    stdout: "pipe",
    stderr: "pipe",
  });
  const [stdout, stderr] = await Promise.all([
    new Response(run.stdout).text(),
    new Response(run.stderr).text(),
  ]);
  const output = stdout + stderr;
  expect(await run.exited).toBe(0);
  expect(output).not.toContain("canary");
  expect(output.match(/mail sent/g)).toHaveLength(1);
  expect(output).toContain("from=[redacted]");
});
