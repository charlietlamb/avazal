import { describe, expect, test } from "bun:test";
import { Effect } from "effect";
import { SlackFake } from "../../src/slack/slack-fake";
import { aliceToken, CALLBACK, call, consent, run } from "./support";

describe("SlackFake auth", () => {
  test("consent redirects with a code and state, or access_denied when refused", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const query = {
          client_id: "fake-client-id",
          redirect_uri: CALLBACK,
          user_scope: "channels:history,users:read",
        };
        const granted = yield* consent({ ...query, state: "s1" });
        yield* fake.refuseConsent();
        const refused = yield* consent({ ...query, state: "s2" });

        expect(granted).toEqual([302, `${CALLBACK}?code=fake-code-1&state=s1`]);
        expect(refused).toEqual([
          302,
          `${CALLBACK}?error=access_denied&state=s2`,
        ]);
        expect(yield* fake.scopeRequests()).toEqual([
          { scope: [], userScope: ["channels:history", "users:read"] },
          { scope: [], userScope: ["channels:history", "users:read"] },
        ]);
      })
    ));

  test("oauth.v2.access exchanges the code for a user token that passes auth.test", () =>
    run(
      Effect.gen(function* () {
        yield* consent({
          client_id: "fake-client-id",
          redirect_uri: CALLBACK,
          user_scope: "channels:history,users:read",
        });
        const access = yield* call("oauth.v2.access", {
          client_id: "fake-client-id",
          client_secret: "fake-client-secret",
          code: "fake-code-1",
          redirect_uri: CALLBACK,
        });
        const reused = yield* call("oauth.v2.access", {
          client_id: "fake-client-id",
          client_secret: "fake-client-secret",
          code: "fake-code-1",
        });
        const identity = yield* call(
          "auth.test",
          {},
          access.body.authed_user.access_token
        );

        expect(access.body).toEqual({
          ok: true,
          app_id: "A0FAKEAPP",
          authed_user: {
            id: "U0ALICE",
            scope: "channels:history,users:read",
            access_token: "xoxp-T0FAKE-U0ALICE-8",
            token_type: "user",
          },
          team: { id: "T0FAKE", name: "Fake Workspace" },
          enterprise: null,
          is_enterprise_install: false,
        });
        expect(reused.body).toEqual({ ok: false, error: "invalid_code" });
        expect(identity.body).toEqual({
          ok: true,
          url: "https://fake-workspace.slack.com/",
          team: "Fake Workspace",
          user: "alice",
          team_id: "T0FAKE",
          user_id: "U0ALICE",
          is_enterprise_install: false,
        });
      })
    ));

  test("revoked and missing tokens are rejected", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* SlackFake;
        const token = yield* aliceToken;
        const envelope = yield* fake.revoke("U0ALICE");
        const revoked = yield* call("auth.test", {}, token);
        const missing = yield* call("auth.test", {});

        expect(envelope.event).toEqual({
          type: "tokens_revoked",
          tokens: { oauth: ["U0ALICE"], bot: [] },
          event_ts: "0.000009",
        });
        expect(revoked.body).toEqual({ ok: false, error: "token_revoked" });
        expect(missing.body).toEqual({ ok: false, error: "not_authed" });
        expect(
          (yield* fake.requests()).map(({ method, params, tokenUserId }) => [
            method,
            params,
            tokenUserId,
          ])
        ).toEqual([
          ["auth.test", {}, "U0ALICE"],
          ["auth.test", {}, undefined],
        ]);
      })
    ));
});
