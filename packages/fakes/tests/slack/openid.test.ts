import { describe, expect, test } from "bun:test";
import { createPublicKey, createVerify } from "node:crypto";
import { Effect } from "effect";
import { SlackFake } from "../../src/slack/slack-fake";
import { CALLBACK, call, run } from "./support";

const CLIENT = {
  client_id: "fake-client-id",
  client_secret: "fake-client-secret",
};

const fetchJson = (url: string) =>
  Effect.promise(async () => (await fetch(url)).json());

const signIn = (query: Record<string, string>) =>
  Effect.gen(function* () {
    const discovery = yield* fetchJson((yield* SlackFake).openIdDiscoveryUrl);
    const location = yield* Effect.promise(async () => {
      const response = await fetch(
        `${discovery.authorization_endpoint}?${new URLSearchParams({
          client_id: CLIENT.client_id,
          redirect_uri: CALLBACK,
          response_type: "code",
          scope: "openid email profile",
          state: "st",
          ...query,
        })}`,
        { redirect: "manual" }
      );
      return new URL(response.headers.get("location") ?? "");
    });
    return { discovery, location };
  });

const decodeSegment = (segment: string | undefined) =>
  JSON.parse(Buffer.from(segment ?? "", "base64url").toString());

describe("SlackFake OpenID", () => {
  test("discovery points at the fake's authorize, token, userinfo and keys", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const discovery = yield* fetchJson(fake.openIdDiscoveryUrl);
        const origin = new URL(fake.apiUrl).origin;
        expect(discovery).toMatchObject({
          issuer: origin,
          authorization_endpoint: `${origin}/openid/connect/authorize`,
          token_endpoint: `${fake.apiUrl}/openid.connect.token`,
          userinfo_endpoint: `${fake.apiUrl}/openid.connect.userInfo`,
          jwks_uri: `${origin}/openid/connect/keys`,
          id_token_signing_alg_values_supported: ["RS256"],
        });
      })
    ));

  test("a code becomes a signed id token with Slack's team and user claims", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        yield* fake.consentAs("U0BOB");
        const { discovery, location } = yield* signIn({ nonce: "n-1" });
        const code = location.searchParams.get("code") ?? "";
        expect(location.searchParams.get("state")).toBe("st");
        const token = yield* call("openid.connect.token", {
          ...CLIENT,
          code,
          redirect_uri: CALLBACK,
          grant_type: "authorization_code",
        });
        const reused = yield* call("openid.connect.token", { ...CLIENT, code });
        const [header, claims, signature] = String(token.body.id_token).split(
          "."
        );
        const { keys } = yield* fetchJson(discovery.jwks_uri);
        const verified = createVerify("RSA-SHA256")
          .update(`${header}.${claims}`)
          .verify(
            createPublicKey({ key: keys[0], format: "jwk" }),
            Buffer.from(signature ?? "", "base64url")
          );
        const userInfo = yield* call(
          "openid.connect.userInfo",
          {},
          token.body.access_token
        );

        expect(verified).toBe(true);
        expect(decodeSegment(header)).toMatchObject({ alg: "RS256" });
        expect(decodeSegment(claims)).toMatchObject({
          iss: discovery.issuer,
          aud: CLIENT.client_id,
          nonce: "n-1",
          sub: "U0BOB",
          "https://slack.com/user_id": "U0BOB",
          "https://slack.com/team_id": "T0FAKE",
          email_verified: true,
        });
        expect(decodeSegment(claims).email).toBeString();
        expect(userInfo.body).toMatchObject({
          ok: true,
          sub: "U0BOB",
          "https://slack.com/team_id": "T0FAKE",
        });
        expect(reused.body).toEqual({ ok: false, error: "invalid_code" });
      })
    ));

  test("a user added with an unverified email signs in with email_verified false", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        yield* fake.addUser({
          id: "U0UNVERIFIED",
          name: "dana",
          realName: "Dana Unverified",
          email: "dana@example.test",
          emailVerified: false,
        });
        yield* fake.consentAs("U0UNVERIFIED");
        const { location } = yield* signIn({});
        const token = yield* call("openid.connect.token", {
          ...CLIENT,
          code: location.searchParams.get("code") ?? "",
          redirect_uri: CALLBACK,
          grant_type: "authorization_code",
        });
        const userInfo = yield* call(
          "openid.connect.userInfo",
          {},
          token.body.access_token
        );
        const [, claims] = String(token.body.id_token).split(".");
        expect(decodeSegment(claims)).toMatchObject({
          sub: "U0UNVERIFIED",
          email: "dana@example.test",
          email_verified: false,
        });
        expect(userInfo.body).toMatchObject({ email_verified: false });
      })
    ));

  test("an OpenID code can't be exchanged through oauth.v2.access", () =>
    run(
      Effect.gen(function* () {
        const { location } = yield* signIn({});
        const access = yield* call("oauth.v2.access", {
          ...CLIENT,
          code: location.searchParams.get("code") ?? "",
        });
        expect(access.body).toEqual({ ok: false, error: "invalid_code" });
      })
    ));

  test("userInfo refuses a token without the openid scope", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const plain = yield* fake.grantToken("U0ALICE", ["channels:history"]);
        const userInfo = yield* call("openid.connect.userInfo", {}, plain);
        expect(userInfo.body).toEqual({ ok: false, error: "missing_scope" });
      })
    ));

  test("a refused consent redirects with access_denied", () =>
    run(
      Effect.gen(function* () {
        yield* (yield* SlackFake).refuseConsent();
        const { location } = yield* signIn({});
        expect(location.searchParams.get("error")).toBe("access_denied");
      })
    ));
});
