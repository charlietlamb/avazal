import { describe, expect, test } from "bun:test";
import { Cause, Effect, Either, FiberId, Logger, Schema } from "effect";
import {
  redactAttribute,
  redacting,
  redactingForExport,
  redactUrl,
  summarizeCause,
} from "../src/log-redaction";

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

describe("redactAttribute", () => {
  test("redacts sealed keys by their last dotted segment", () => {
    expect(redactAttribute("token", "canary")).toBe("[redacted]");
    expect(redactAttribute("http.request.header.cookie", "canary")).toBe(
      "[redacted]"
    );
    expect(redactAttribute("http.request.header.x-api-key", "canary")).toBe(
      "[redacted]"
    );
    expect(redactAttribute("url.query", "q=canary")).toBe("[redacted]");
    expect(
      redactAttribute("http.request.header.x-forwarded-for", "203.0.113.9")
    ).toBe("[redacted]");
    expect(redactAttribute("accountId", "a_1")).toBe("a_1");
  });

  test("keeps the path of url.full and drops query values", () => {
    expect(redactAttribute("url.full", "https://x.test/v1?q=canary")).toBe(
      "/v1?q=[redacted]"
    );
  });
});

describe("redactingForExport", () => {
  test("replaces the cause with its error labels", async () => {
    const seen: { cause: string; annotations: string }[] = [];
    const capture = redactingForExport(
      Logger.make(({ cause, annotations }) => {
        seen.push({
          cause: Cause.pretty(cause),
          annotations: JSON.stringify([...annotations]),
        });
      })
    );
    await Effect.runPromise(
      Effect.logError("failed", Cause.die(new TypeError("canary"))).pipe(
        Effect.provide(Logger.replace(Logger.defaultLogger, capture))
      )
    );
    expect(JSON.stringify(seen)).not.toContain("canary");
    expect(seen[0]?.annotations).toContain("defect:TypeError");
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
    expect(summary).toBe("ParseError(Type@accountId)");
    expect(summary).not.toContain("canary");
  });

  test("points a decode defect at the field that broke, never at content keys", () => {
    const decoded = Schema.decodeUnknownEither(
      Schema.Struct({
        links: Schema.Array(
          Schema.Struct({ basis: Schema.String.pipe(Schema.maxLength(3)) })
        ),
        data: Schema.Record({ key: Schema.String, value: Schema.Number }),
      }),
      { errors: "all" }
    )({
      links: [{ basis: "ok" }, { basis: "canary-basis" }],
      data: { "canary key": "x" },
    });
    if (Either.isRight(decoded)) {
      throw new Error("expected the decode to fail");
    }
    const summary = summarizeCause(Cause.die(decoded.left));
    expect(summary).toBe(
      "defect:ParseError(Refinement@links.1.basis Type@data.*)"
    );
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
