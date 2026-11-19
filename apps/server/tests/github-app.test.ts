import { expect, spyOn, test } from "bun:test";
import { generateKeyPairSync } from "node:crypto";
import { Effect, Redacted } from "effect";
import { verifyGithubInstallation } from "../src/routes/github-app";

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
