import { expect, test } from "bun:test";
import { Auth, type AuthInstance } from "@avazal/auth";
import { Effect, Logger } from "effect";
import { makeConsentErrorUrlOf } from "../../src/routes/auth/consent-error-url";

test("a failed consent error url lookup logs and falls back to no url", async () => {
  const lines: string[] = [];
  const capture = Logger.replace(
    Logger.defaultLogger,
    Logger.map(Logger.logfmtLogger, (line) => {
      lines.push(line);
    })
  );
  const failing = {
    get $context() {
      return Promise.reject(new Error("verification store down"));
    },
  } as unknown as AuthInstance;
  const errorUrlOf = Effect.runSync(
    makeConsentErrorUrlOf.pipe(
      Effect.provideService(Auth, failing),
      Effect.provide(capture)
    )
  );
  expect(await errorUrlOf("abc")).toBeUndefined();
  const logged = lines.join("\n");
  expect(logged).toContain("consent error url lookup failed");
  expect(logged).toContain("verification store down");
});
