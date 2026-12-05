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

test.each([
  {
    owner: { id: 27, login: "fixture-owner", type: "Organization" },
    type: "Organization",
    total: 1050,
  },
  {
    owner: { id: 27, login: "fixture-owner", type: "User" },
    type: "User",
    total: 1,
  },
  {
    owner: { id: 27, slug: "fixture-owner" },
    type: "Enterprise",
    total: 1,
  },
])("verifies a $type installation and collects all $total granted repositories", async ({
  owner,
  type,
  total,
}) => {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const pages: number[] = [];
  const respond = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.pathname === "/app/installations/42") {
      expect(new Headers(init?.headers).get("authorization")).not.toBe(
        "Bearer fixture-token"
      );
      return Promise.resolve(
        Response.json({
          app_id: 7,
          account: owner,
          repository_selection: "selected",
          suspended_at: null,
        })
      );
    }
    expect(url.pathname).toBe("/user/installations/42/repositories");
    expect(new Headers(init?.headers).get("authorization")).toBe(
      "Bearer fixture-token"
    );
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
    expect(result.githubOwnerLogin).toBe("fixture-owner");
    expect(result.githubOwnerType).toBe(type);
    expect(result.repositorySelection).toBe("selected");
    expect(result.repositoryIds).toEqual(
      Array.from({ length: total }, (_, index) => String(index + 1))
    );
    expect(pages).toEqual(
      Array.from({ length: Math.ceil(total / 100) }, (_, index) => index + 1)
    );
  } finally {
    fetch.mockRestore();
  }
});
