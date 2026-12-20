import { describe, expect, test } from "bun:test";
import { Effect, Logger } from "effect";
import { failureFor, modifyFailureFor } from "../src/transport/responses";

const loggedLines = async (status: number, body: string) => {
  const lines: string[] = [];
  const capture = Logger.replace(
    Logger.defaultLogger,
    Logger.map(Logger.logfmtLogger, (line) => {
      lines.push(line);
    })
  );
  const error = await Effect.runPromise(
    failureFor(status, body, undefined).pipe(
      Effect.flip,
      Effect.provide(capture)
    )
  );
  return { error, logged: lines.join("\n") };
};

describe("failureFor", () => {
  test("a rate limit logs Google's reason codes, never its message text", async () => {
    const { error, logged } = await loggedLines(
      403,
      JSON.stringify({
        error: {
          code: 403,
          message:
            "Quota exceeded for canary@example.com reading canary-subject",
          errors: [{ reason: "userRateLimitExceeded" }],
        },
      })
    );
    expect(error._tag).toBe("RateLimited");
    expect(logged).not.toContain("canary");
    expect(logged).toContain("reasons=userRateLimitExceeded");
    expect(logged).toContain("status=403");
  });

  test("an unparseable rate limit body is not echoed into the log", async () => {
    const { logged } = await loggedLines(429, "<html>canary-body</html>");
    expect(logged).not.toContain("canary");
    expect(logged).toContain("reasons=unknown");
  });

  test.each([
    { errors: [{ reason: "insufficientPermissions" }] },
    {
      details: [
        {
          "@type": "type.googleapis.com/google.rpc.ErrorInfo",
          reason: "ACCESS_TOKEN_SCOPE_INSUFFICIENT",
          domain: "googleapis.com",
        },
      ],
    },
  ])("requires reconnect only for explicit scope errors: %p", async (details) => {
    const body = JSON.stringify({ error: details });
    const { error } = await loggedLines(403, body);
    expect(error._tag).toBe("AuthRevoked");
    expect(
      (
        await Effect.runPromise(
          Effect.flip(modifyFailureFor(403, body, undefined))
        )
      )._tag
    ).toBe("AuthRevoked");
  });

  test.each([
    { status: "PERMISSION_DENIED" },
    { errors: [{ reason: "forbidden" }] },
    { errors: [{ reason: "accessNotConfigured" }] },
  ])("keeps ambiguous 403s retryable: %p", async (details) => {
    const { error } = await loggedLines(
      403,
      JSON.stringify({ error: details })
    );
    expect(error._tag).toBe("Transient");
  });

  test("other failures carry only the status", async () => {
    const { error } = await loggedLines(500, "canary-body");
    expect(error).toMatchObject({ _tag: "Transient", reason: "gmail 500" });
  });

  test("a quotaExceeded modify is a rate limit, not a rejection", async () => {
    const failure: Effect.Effect<never, { readonly _tag: string }> =
      modifyFailureFor(
        403,
        JSON.stringify({
          error: {
            code: 403,
            message: "",
            errors: [{ reason: "quotaExceeded" }],
          },
        }),
        undefined
      );
    const error = await Effect.runPromise(
      failure.pipe(
        Effect.flip,
        Effect.provide(Logger.remove(Logger.defaultLogger))
      )
    );
    expect(error._tag).toBe("RateLimited");
  });
});
