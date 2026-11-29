import { expect, test } from "bun:test";
import { FetchHttpClient } from "@effect/platform";
import { Effect } from "effect";
import { identifyBot } from "../../src/auth/oauth-bot";

const installer = (profile: Readonly<Record<string, unknown>>) =>
  Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(request) {
      const method = new URL(request.url).pathname.slice(1);
      return method === "auth.test"
        ? Response.json({
            ok: true,
            team_id: "T1",
            user_id: "UB",
            bot_id: "B1",
          })
        : Response.json({
            ok: true,
            user: {
              id: "U1",
              team_id: "T1",
              name: "sam",
              profile: { email: "sam@example.test" },
              ...profile,
            },
          });
    },
  });

const identify = async (profile: Readonly<Record<string, unknown>>) => {
  const server = installer(profile);
  try {
    return await Effect.runPromise(
      identifyBot(`http://127.0.0.1:${server.port}`, "xoxb-fixture", {
        teamId: "T1",
        installerId: "U1",
      }).pipe(Effect.provide(FetchHttpClient.layer), Effect.either)
    );
  } finally {
    server.stop(true);
  }
};

test("any member Slack lets install the app can install it", async () => {
  const result = await identify({ is_admin: false, is_owner: false });
  expect(result._tag).toBe("Right");
});

test("a bot or deleted installer is still refused", async () => {
  for (const profile of [{ is_bot: true }, { deleted: true }]) {
    const result = await identify(profile);
    expect(result._tag).toBe("Left");
  }
});
