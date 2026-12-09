import { afterAll, describe, expect, test } from "bun:test";
import { generateKeyPairSync } from "node:crypto";
import { Effect, Redacted } from "effect";
import { githubContainedPulls } from "../../../src/sources/github/contained-pulls";

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });

const pulls = (...found: [number, string | null][]) => ({
  commit: {
    associatedPullRequests: {
      nodes: found.map(([number, mergedAt]) => ({ number, mergedAt })),
    },
  },
});

const asked: unknown[] = [];
const server = Bun.serve({
  port: 0,
  fetch: async (request) => {
    const { pathname } = new URL(request.url);
    if (pathname.endsWith("/access_tokens")) {
      return Response.json({ token: "ghs_test" });
    }
    asked.push(await request.json());
    return Response.json({
      data: {
        repository: {
          pullRequest: {
            commits: {
              nodes: [
                pulls(
                  [6799, "2026-12-08T10:00:00Z"],
                  [6906, "2026-12-08T19:09:02Z"]
                ),
                pulls(
                  [6905, "2026-12-08T18:30:00Z"],
                  [6908, "2026-12-08T18:50:00Z"]
                ),
                pulls([6910, "2026-12-08T19:21:34Z"], [6911, null]),
                pulls([6799, "2026-12-08T10:00:00Z"]),
              ],
            },
          },
        },
      },
    });
  },
});

afterAll(() => server.stop());

const contained = githubContainedPulls({
  apiOrigin: `http://localhost:${server.port}`,
  id: "1",
  key: Redacted.make(
    privateKey.export({ type: "pkcs8", format: "pem" }).toString()
  ),
});

describe("contained pulls", () => {
  test("a merge contains the pull requests merged before it among its commits, never itself or later ones", async () => {
    const found = await Effect.runPromise(
      contained({
        installationId: 7,
        mergedAt: "2026-12-08T19:09:02Z",
        number: 6906,
        repo: "useautumn/autumn",
      })
    );
    expect(found).toEqual([6799, 6905, 6908]);
    expect(asked).toMatchObject([
      { variables: { owner: "useautumn", name: "autumn", number: 6906 } },
    ]);
  });

  test("GitHub being unreachable records no contents rather than failing the merge", async () => {
    const offline = githubContainedPulls({
      apiOrigin: "http://localhost:1",
      id: "1",
      key: Redacted.make("not a key"),
    });
    expect(
      await Effect.runPromise(
        offline({
          installationId: 7,
          mergedAt: "2026-12-08T19:09:02Z",
          number: 6906,
          repo: "useautumn/autumn",
        })
      )
    ).toEqual([]);
  });
});
