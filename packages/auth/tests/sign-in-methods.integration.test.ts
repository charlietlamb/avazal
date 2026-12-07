import { expect } from "bun:test";
import { Auth } from "@avazal/auth";
import { Database } from "@avazal/db/client";
import { user } from "@avazal/db/schema";
import { browserSession } from "@avazal/testing/auth-session";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { API_ORIGIN, authHarness, WEB_ORIGIN } from "./auth-test-layer";

const attempts = [
  [
    "/api/auth/sign-up/email",
    { name: "Mallory", email: "ceo@victim.test", password: "hunter2hunter2" },
  ],
  [
    "/api/auth/sign-in/email",
    { email: "ceo@victim.test", password: "hunter2hunter2" },
  ],
  ["/api/auth/sign-in/magic-link", { email: "ceo@victim.test" }],
] as const;

it.live(authHarness({ passwordSignIn: false }), 60_000)(
  "sign-in methods",
  (it) => {
    it.effect(
      "nobody can create an account for an email they have not proven",
      () =>
        Effect.gen(function* () {
          const auth = yield* Auth;
          const browser = browserSession(
            (request) => auth.handler(request),
            API_ORIGIN,
            WEB_ORIGIN
          );
          const statuses = yield* Effect.forEach(attempts, ([path, body]) =>
            Effect.promise(() =>
              browser.post(path, body).then((response) => response.status)
            )
          );
          const users = yield* Effect.flatMap(Database, (db) =>
            Effect.promise(() => db.select({ id: user.id }).from(user))
          );
          expect(statuses.every((status) => status >= 400)).toBe(true);
          expect(users).toEqual([]);
        })
    );
  }
);
