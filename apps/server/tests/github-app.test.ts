import { expect, spyOn, test } from "bun:test";
import { generateKeyPairSync } from "node:crypto";
import { it } from "@avazal/testing/effect-test";
import { Deferred, Effect, Fiber, Redacted, Schema, TestClock } from "effect";
import {
  githubRequest,
  verifyGithubInstallation,
} from "../src/routes/github-app";

it.effect("GitHub request timeout aborts a stalled response body", () =>
  Effect.gen(function* () {
    const started = yield* Deferred.make<AbortSignal>();
    const respond = (_input: RequestInfo | URL, init?: RequestInit) => {
      const signal = init?.signal;
      if (!signal) {
        return Promise.reject(new Error("Expected an abort signal"));
      }
      return Promise.resolve(
        new Response(
          new ReadableStream({
            start(controller) {
              signal.addEventListener(
                "abort",
                () => controller.error(signal.reason),
                { once: true }
              );
              Effect.runSync(Deferred.succeed(started, signal));
            },
          })
        )
      );
    };
    const request = spyOn(globalThis, "fetch").mockImplementation(
      Object.assign(respond, { preconnect: () => undefined })
    );
    try {
      const pending = yield* Effect.fork(
        Effect.either(
          githubRequest(
            "/test",
            "fixture-token",
            Schema.String,
            "https://api.github.com"
          )
        )
      );
      const signal = yield* Deferred.await(started);
      yield* TestClock.adjust("8 seconds");
      const result = yield* Fiber.join(pending);
      expect(result._tag).toBe("Left");
      expect(signal.aborted).toBe(true);
    } finally {
      request.mockRestore();
    }
  })
);

test("GitHub installation verification collects more than 1,000 repositories", async () => {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const pages: number[] = [];
  const total = 1050;
  const respond = (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    if (url.pathname === "/app/installations/42") {
      return Promise.resolve(
        Response.json({ app_id: 7, account: { id: 27 }, suspended_at: null })
      );
    }
    expect(url.pathname).toBe("/user/installations/42/repositories");
    const page = Number(url.searchParams.get("page"));
    const size = Number(url.searchParams.get("per_page"));
    pages.push(page);
    const first = (page - 1) * size;
    return Promise.resolve(
      Response.json({
        total_count: total,
        repositories: Array.from(
          { length: Math.max(0, Math.min(size, total - first)) },
          (_, index) => ({ id: first + index + 1 })
        ),
      })
    );
  };
  const fetch = spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(respond, { preconnect: () => undefined })
  );
  try {
    const result = await Effect.runPromise(
      verifyGithubInstallation(
        {
          id: "7",
          key: Redacted.make(
            privateKey.export({ type: "pkcs8", format: "pem" })
          ),
        },
        "42",
        Redacted.make("fixture-token")
      )
    );
    expect(result.githubOwnerId).toBe("27");
    expect(result.repositoryIds).toEqual(
      Array.from({ length: total }, (_, index) => String(index + 1))
    );
    expect(pages).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  } finally {
    fetch.mockRestore();
  }
});
