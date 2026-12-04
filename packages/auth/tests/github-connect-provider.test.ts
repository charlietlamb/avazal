import { expect, test } from "bun:test";
import { betterAuth } from "better-auth";
import { genericOAuth } from "better-auth/plugins";
import { Redacted } from "effect";
import {
  githubConnectProvider,
  githubLinkOnly,
} from "../src/connections/github-provider";

const APP_ORIGIN = "http://localhost:3005";
const REDIRECT =
  "https://api.example.com/api/auth/oauth2/callback/github-connect";

test("the App provider is PKCE-enabled and cannot start a sign-in flow", async () => {
  const provider = githubConnectProvider({
    clientId: "test-client",
    clientSecret: Redacted.make("test-secret"),
    redirectUrl: REDIRECT,
  });
  expect(provider).toMatchObject({
    providerId: "github-connect",
    scopes: ["offline_access"],
    pkce: true,
    disableSignUp: true,
    redirectURI: REDIRECT,
  });
  const auth = betterAuth({
    baseURL: APP_ORIGIN,
    secret: "test-secret-with-more-than-32-characters",
    emailAndPassword: { enabled: true },
    hooks: { before: githubLinkOnly },
    plugins: [genericOAuth({ config: [provider] })],
  });
  const send = (path: string, payload: object, cookie = "") =>
    auth.handler(
      new Request(`${APP_ORIGIN}/api/auth${path}`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: APP_ORIGIN,
          cookie,
        },
        body: JSON.stringify(payload),
      })
    );
  const signIn = await send("/sign-in/oauth2", {
    providerId: "github-connect",
  });
  expect(signIn.status).toBe(400);
  expect(await signIn.json()).toMatchObject({
    message: "GitHub for work can only be linked to an existing account.",
  });
  const link = await send("/oauth2/link", {
    providerId: "github-connect",
    callbackURL: "/w/settings/organization",
  });
  expect(link.status).toBe(401);

  const signedUp = await send("/sign-up/email", {
    name: "Work owner",
    email: "owner@example.com",
    password: "test-password",
  });
  expect(signedUp.status).toBe(200);
  const cookie = signedUp.headers
    .getSetCookie()
    .map((header) => header.split(";", 1)[0])
    .join("; ");
  const started = await send(
    "/oauth2/link",
    { providerId: "github-connect", callbackURL: "/w/settings/organization" },
    cookie
  );
  expect(started.status).toBe(200);
  const authorize = new URL((await started.json()).url);
  expect(authorize.searchParams.get("redirect_uri")).toBe(REDIRECT);
  expect(authorize.searchParams.get("code_challenge_method")).toBe("S256");
});
