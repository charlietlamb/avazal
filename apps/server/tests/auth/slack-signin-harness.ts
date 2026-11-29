import { SLACK_SIGNIN_PROVIDER_ID } from "@avazal/auth/connections/chat-providers";
import { Database } from "@avazal/db/client";
import { account, user } from "@avazal/db/schema";
import { type Session, signUp } from "@avazal/testing/auth-session";
import { and, eq } from "drizzle-orm";
import { Effect } from "effect";
import { apiClient } from "../api-client";
import { authSession, WEB_URL } from "../worker/worker-harness";

export const SIGN_IN_WITH_SLACK = "/api/auth/sign-in/oauth2";
export const LINK_SLACK = "/api/auth/oauth2/link";

export const continueWithSlack = (
  session: Session,
  path: typeof SIGN_IN_WITH_SLACK | typeof LINK_SLACK
) =>
  Effect.promise(async () => {
    const started = await session.post(path, {
      providerId: SLACK_SIGNIN_PROVIDER_ID,
      callbackURL: `${WEB_URL}/chat`,
      errorCallbackURL: `${WEB_URL}/sign-in`,
    });
    const { url }: { readonly url: string } = await started.json();
    const consent = await fetch(url, { redirect: "manual" });
    const callback = new URL(consent.headers.get("location") ?? "");
    const landed = await session.get(`${callback.pathname}${callback.search}`);
    return landed.headers.get("location") ?? "";
  });

export const slackAccountsOf = (userId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ accountId: account.accountId })
        .from(account)
        .where(
          and(
            eq(account.userId, userId),
            eq(account.providerId, SLACK_SIGNIN_PROVIDER_ID)
          )
        )
    )
  );

export const userIdOf = (email: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.select({ id: user.id }).from(user).where(eq(user.email, email))
    )
  ).pipe(Effect.map(([found]) => found?.id ?? ""));

const segment = (value: unknown) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

const idToken = (claims: Record<string, unknown>) =>
  `${segment({ alg: "RS256" })}.${segment(claims)}.signature`;

export const signedInWithSlack = (
  slug: string,
  slackUser: string,
  team: string
) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const email = `${slug}@personal-mail.test`;
    const browser = yield* authSession;
    yield* signUp(browser, email);
    const id = yield* userIdOf(email);
    yield* Effect.promise(() =>
      db
        .update(account)
        .set({
          providerId: SLACK_SIGNIN_PROVIDER_ID,
          accountId: slackUser,
          idToken: idToken({
            sub: slackUser,
            email,
            email_verified: true,
            "https://slack.com/user_id": slackUser,
            "https://slack.com/team_id": team,
          }),
        })
        .where(eq(account.userId, id))
    );
    return { id, call: yield* apiClient(browser) };
  });
