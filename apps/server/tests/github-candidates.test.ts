import { expect, spyOn, test } from "bun:test";
import { generateKeyPairSync } from "node:crypto";
import { Effect, Redacted } from "effect";
import { githubCandidates } from "../src/routes/github-candidates";

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const config = {
  id: "1",
  key: Redacted.make(privateKey.export({ type: "pkcs8", format: "pem" })),
};
const repo = (id: number, name: string) => ({
  id,
  name,
  owner: { login: "acme" },
});

test("candidates list open PRs before branches from granted repositories only", async () => {
  const respond = (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    switch (url.pathname) {
      case "/app/installations/42/access_tokens":
        return Promise.resolve(Response.json({ token: "fixture" }));
      case "/installation/repositories":
        return Promise.resolve(
          Response.json({
            repositories: [repo(22, "app"), repo(23, "secret")],
          })
        );
      case "/repos/acme/app/pulls":
        expect(url.searchParams.get("state")).toBe("open");
        return Promise.resolve(
          Response.json([{ number: 7, title: "Retry webhooks" }])
        );
      case "/repos/acme/app/branches":
        return Promise.resolve(Response.json([{ name: "feat/retry" }]));
      default:
        throw new Error(`Unexpected path ${url.pathname}`);
    }
  };
  const fetch = spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(respond, { preconnect: () => undefined })
  );
  try {
    const found = await Effect.runPromise(
      githubCandidates(config, "https://api.github.com", [
        { id: "42", repositoryIds: ["22"] },
      ])
    );
    expect(found).toEqual([
      {
        kind: "pull",
        repository: "acme/app",
        title: "Retry webhooks",
        number: 7,
        url: "https://github.com/acme/app/pull/7",
      },
      {
        kind: "branch",
        repository: "acme/app",
        title: "feat/retry",
        number: null,
        url: "https://github.com/acme/app/tree/feat/retry",
      },
    ]);
  } finally {
    fetch.mockRestore();
  }
});

test("an installation GitHub refuses yields no candidates instead of failing", async () => {
  const fetch = spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(() => Promise.resolve(new Response(null, { status: 401 })), {
      preconnect: () => undefined,
    })
  );
  try {
    expect(
      await Effect.runPromise(
        githubCandidates(config, "https://api.github.com", [
          { id: "42", repositoryIds: ["22"] },
        ])
      )
    ).toEqual([]);
  } finally {
    fetch.mockRestore();
  }
});
