import { expect, spyOn, test } from "bun:test";
import { generateKeyPairSync } from "node:crypto";
import { Effect, Redacted } from "effect";
import { githubDevelopmentIdentity } from "../src/routes/github-development-identity";
import { resolveGithubDevelopment } from "../src/routes/github-development-provider";

test("GitHub development URLs preserve full branches and reject noncanonical identities", () => {
  expect(
    githubDevelopmentIdentity("https://github.com/acme/app/tree/dev%2FABC-2")
  ).toEqual({
    kind: "branch",
    owner: "acme",
    repo: "app",
    branch: "dev/ABC-2",
  });
  expect(
    githubDevelopmentIdentity("https://github.com/acme/app/pull/7")
  ).toEqual({
    kind: "pull",
    owner: "acme",
    repo: "app",
    number: 7,
  });
  for (const url of [
    "https://github.com.evil/acme/app/pull/7",
    "https://github.com/acme/app/pull/7/files",
    "https://github.com/acme/app/tree/dev/%2e%2e/topic",
    "https://github.com/acme/app/tree/dev//topic",
    "https://github.com/acme/app/tree/dev/topic.lock",
    "https://github.com/acme/app/tree/dev/%00topic",
    "https://github.com/acme/app/tree/dev/%-junk",
  ]) {
    expect(githubDevelopmentIdentity(url)).toBeNull();
  }
});

test("branch resolution scopes exact open heads to the authorized immutable repository", async () => {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const config = {
    id: "1",
    key: Redacted.make(privateKey.export({ type: "pkcs8", format: "pem" })),
  };
  const repo = { id: 22, owner: { login: "Acme" }, name: "app" };
  const pull = (id: number, headRepo = repo, ref = "dev/ABC-2") => ({
    id,
    number: id,
    state: "open",
    merged_at: null,
    merge_commit_sha: "preview",
    head: { ref, repo: headRepo, sha: "head" },
    base: { ref: "main", repo },
  });
  const respond = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    switch (url.pathname) {
      case "/app/installations/42/access_tokens":
        expect(init?.method).toBe("POST");
        return Promise.resolve(Response.json({ token: "fixture" }));
      case "/repos/acme/app":
        return Promise.resolve(Response.json(repo));
      case "/repos/acme/app/git/ref/heads/dev/ABC-2":
        return Promise.resolve(
          Response.json({
            ref: "refs/heads/dev/ABC-2",
            object: { sha: "head" },
          })
        );
      case "/repos/acme/app/pulls":
        expect(url.searchParams.get("head")).toBe("Acme:dev/ABC-2");
        return Promise.resolve(
          Response.json([
            pull(7),
            pull(8, { ...repo, id: 23 }),
            pull(9, repo, "ABC-2"),
          ])
        );
      default:
        throw new Error("Unexpected path");
    }
  };
  const fetch = spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(respond, { preconnect: () => undefined })
  );
  try {
    const resolve = (repositoryIds: readonly string[]) =>
      resolveGithubDevelopment(
        config,
        "https://api.github.com",
        [{ id: "42", repositoryIds }],
        { kind: "branch", owner: "acme", repo: "app", branch: "dev/ABC-2" }
      );
    const verified = await Effect.runPromise(resolve(["22"]));
    expect(verified.projection.pulls.map(({ id }) => id)).toEqual(["7"]);
    expect(verified.projection.selectedPullId).toBe("7");
    const denied = await Effect.runPromise(Effect.flip(resolve(["23"])));
    expect(denied._tag).toBe("Forbidden");
  } finally {
    fetch.mockRestore();
  }
});
