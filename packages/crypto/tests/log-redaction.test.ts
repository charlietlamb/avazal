import { describe, expect, test } from "bun:test";
import { Effect, Logger } from "effect";
import { redacting } from "../src/log-redaction";

describe("log redaction", () => {
  test("sealed field annotations never reach the log line", async () => {
    const lines: string[] = [];
    const capture = redacting(
      Logger.map(Logger.logfmtLogger, (line) => {
        lines.push(line);
      })
    );
    await Effect.runPromise(
      Effect.logInfo("message synced").pipe(
        Effect.annotateLogs({
          subject: "canary-subject",
          email: "canary@example.com",
          messageId: "mmsg_1",
        }),
        Effect.provide(Logger.replace(Logger.defaultLogger, capture))
      )
    );
    expect(lines.join("\n")).not.toContain("canary");
    expect(lines.join("\n")).toContain("messageId=mmsg_1");
    expect(lines.join("\n")).toContain("subject=[redacted]");
  });
});
