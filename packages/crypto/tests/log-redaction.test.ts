import { describe, expect, test } from "bun:test";
import { Cause, Effect, Either, FiberId, Logger, Schema } from "effect";
import { redacting, redactUrl, summarizeCause } from "../src/log-redaction";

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

describe("redactUrl", () => {
  test("keeps the path and query keys but drops every query value", () => {
    expect(redactUrl("/v1/mail/search?q=canary&q=again&page=2")).toBe(
      "/v1/mail/search?q=[redacted]&page=[redacted]"
    );
    expect(redactUrl("http://localhost:3003/v1/threads?q=canary")).toBe(
      "/v1/threads?q=[redacted]"
    );
  });

  test("leaves a URL without a query as its path", () => {
    expect(redactUrl("http://localhost:3003/v1/threads")).toBe("/v1/threads");
  });
});

describe("summarizeCause", () => {
  test("names a decode failure without printing the payload it rejected", () => {
    const decoded = Schema.decodeUnknownEither(
      Schema.Struct({ accountId: Schema.Number })
    )({ accountId: "canary-payload" });
    if (Either.isRight(decoded)) {
      throw new Error("expected the decode to fail");
    }
    const summary = summarizeCause(Cause.fail(decoded.left));
    expect(summary).toBe("ParseError");
    expect(summary).not.toContain("canary");
  });

  test("labels defects by error name, never by message", () => {
    const summary = summarizeCause(
      Cause.sequential(
        Cause.die(new TypeError("canary in a defect")),
        Cause.fail({ _tag: "Transient" })
      )
    );
    expect(summary).toBe("Transient, defect:TypeError");
  });

  test("reports interruption", () => {
    expect(summarizeCause(Cause.interrupt(FiberId.none))).toBe("interrupted");
  });
});
