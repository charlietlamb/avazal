import { expect } from "bun:test";
import { Auth } from "@avazal/auth";
import { Database } from "@avazal/db/client";
import { account, chatAccount, user } from "@avazal/db/schema";
import { SlackFake } from "@avazal/slack-fake";
import { browserSession, type Session } from "@avazal/testing/auth-session";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import { handleAuth } from "../src/routes/auth/handler";
import { ChatApiHarness } from "./chat-read-harness";
import { SLACK } from "./chat-write-harness";
import { signUpAndOpen } from "./worker-harness";

const API_ORIGIN = "http://127.0.0.1:3003";
const WEB_URL = "http://localhost:3005";
const CALLBACK_URL = `${WEB_URL}/chat`;

const routedSession = Effect.map(Auth, (auth) =>
  browserSession((request) => handleAuth(request, auth), API_ORIGIN, WEB_URL)
);

const finishConsent = (session: Session, started: Response) =>
  Effect.promise(async () => {
    const { url }: { readonly url: string } = await started.json();
    const consent = await fetch(url, { redirect: "manual" });
    const callback = new URL(consent.headers.get("location") ?? "");
    return session.get(`${callback.pathname}${callback.search}`);
  });

const accountsOf = (email: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const rows = yield* Effect.promise(() =>
      db
        .select({ providerId: account.providerId })
        .from(account)
        .innerJoin(user, eq(user.id, account.userId))
        .where(eq(user.email, email))
    );
    const chat = yield* Effect.promise(() =>
      db
        .select({ id: chatAccount.id })
        .from(chatAccount)
        .innerJoin(user, eq(user.id, chatAccount.userId))
        .where(eq(user.email, email))
    );
    return {
      providers: rows.map((row) => row.providerId).sort(),
      chatAccounts: chat.length,
    };
  });

const addSlackUser = (
  memberId: string,
  email: string,
  options: { readonly guest?: boolean } = {}
) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    yield* fake.addUser({
      id: memberId,
      name: memberId.toLowerCase(),
      realName: memberId,
      email,
      ...(options.guest ? { isGuest: true } : {}),
    });
    yield* fake.join({ channel: SLACK.general, user: memberId });
    yield* fake.consentAs(memberId);
  });

it.live(ChatApiHarness, 120_000)("slack identity", (it) => {
  it.effect(
    "signing in with a Slack identity that shares a verified email does not log in as that user",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const email = "chat-victim@acme.test";
        const victim = yield* routedSession;
        yield* signUpAndOpen(victim, email);
        yield* Effect.promise(() =>
          db
            .update(user)
            .set({ emailVerified: true })
            .where(eq(user.email, email))
        );
        yield* addSlackUser("U0ATTACKER", email);

        const attacker = yield* routedSession;
        const started = yield* Effect.promise(() =>
          attacker.post("/api/auth/sign-in/oauth2", {
            providerId: "slack",
            callbackURL: CALLBACK_URL,
          })
        );
        const landed = yield* finishConsent(attacker, started);
        const signedIn = yield* Effect.promise(async () => {
          const response = await attacker.get("/api/auth/get-session");
          return response.json();
        });

        expect({
          location: landed.headers.get("location"),
          signedIn,
          victim: yield* accountsOf(email),
        }).toEqual({
          location: expect.stringContaining("error=account_not_linked"),
          signedIn: null,
          victim: { providers: ["credential"], chatAccounts: 0 },
        });
      })
  );

  it.effect(
    "a Slack guest is refused at connect and no chat account is made",
    () =>
      Effect.gen(function* () {
        const email = "chat-guest@acme.test";
        const session = yield* routedSession;
        yield* signUpAndOpen(session, email);
        yield* addSlackUser("U0GUEST", email, { guest: true });

        const started = yield* Effect.promise(() =>
          session.post("/api/auth/oauth2/link", {
            providerId: "slack",
            callbackURL: CALLBACK_URL,
          })
        );
        const landed = yield* finishConsent(session, started);

        expect({
          status: landed.status,
          location: landed.headers.get("location"),
          guest: yield* accountsOf(email),
        }).toEqual({
          status: 302,
          location: "/chat?error=slack_guest",
          guest: { providers: ["credential"], chatAccounts: 0 },
        });
      })
  );
});
