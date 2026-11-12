import { expect, test } from "bun:test";
import { Effect, Redacted } from "effect";
import { chatProviders } from "../src/connections/chat-providers";

const fixture = async (wrongTeam = false) => {
  const calls: string[] = [];
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(request) {
      const method = new URL(request.url).pathname.slice(1);
      calls.push(method);
      if (method === "token") {
        return Response.json({
          ok: true,
          access_token: "fixture-bot-secret",
          token_type: "bot",
          scope: "conversations.connect:write,users:read,users:read.email",
          team: { id: "T1" },
          authed_user: { id: "U1" },
        });
      }
      if (method === "auth.test") {
        return Response.json({
          ok: true,
          team_id: wrongTeam ? "T2" : "T1",
          user_id: "UBOT",
          bot_id: "B1",
        });
      }
      return Response.json({
        ok: true,
        user: {
          id: "U1",
          team_id: "T1",
          is_admin: true,
          profile: { email: "fixture@example.test" },
        },
      });
    },
  });
  try {
    const origin = `http://127.0.0.1:${server.port}`;
    const providers = chatProviders(
      {
        secret: Redacted.make("secret"),
        url: origin,
        trustedOrigins: [],
        github: undefined,
        gmail: undefined,
        google: undefined,
        slack: {
          clientId: "client",
          clientSecret: Redacted.make("clientsecret"),
          authorizationUrl: `${origin}/authorize`,
          tokenUrl: `${origin}/token`,
          apiUrl: origin,
          redirectUrl: `${origin}/api/auth/oauth2/callback/slack`,
        },
      },
      Effect.runPromise
    );
    const provider = providers.find(
      (entry) => entry.providerId === "slack-connect"
    );
    if (!(provider?.getToken && provider.getUserInfo)) {
      throw new Error("Missing fixture provider");
    }
    expect(provider.scopes).toEqual([
      "chat:write",
      "chat:write.customize",
      "chat:write.public",
      "users:read",
      "users:read.email",
      "conversations.connect:write",
      "conversations.connect:manage",
    ]);
    expect(provider.redirectURI).toBe(
      `${origin}/api/auth/oauth2/callback/slack-connect`
    );
    const token = await provider.getToken({
      code: "fixture-code",
      redirectURI: `${origin}/callback`,
      codeVerifier: "fixture-verifier",
    });
    expect(token?.accessToken).toBe("fixture-bot-secret");
    expect(token?.idToken).not.toContain("fixture-bot-secret");
    if (!token) {
      throw new Error("Missing fixture token");
    }
    return { identity: await provider.getUserInfo(token), calls };
  } finally {
    server.stop(true);
  }
};

test("separate Connect OAuth keeps bot grant and validates real installer identity", async () => {
  const { identity, calls } = await fixture();
  expect(identity).toMatchObject({
    id: "T1:U1",
    email: "fixture@example.test",
    emailVerified: false,
  });
  expect(calls).toEqual(["token", "auth.test", "users.info"]);
});
test("Connect OAuth rejects bot grant for a different workspace", async () => {
  await expect(fixture(true)).rejects.toThrow(
    "Slack Connect installation identity does not match"
  );
});
