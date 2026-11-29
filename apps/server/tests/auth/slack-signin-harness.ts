import { SLACK_SIGNIN_PROVIDER_ID } from "@avazal/auth/connections/chat-providers";
import { Database } from "@avazal/db/client";
import { account, user } from "@avazal/db/schema";
import { signUp } from "@avazal/testing/auth-session";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import { apiClient } from "../api-client";
import { authSession } from "../worker/worker-harness";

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
    const [found] = yield* Effect.promise(() =>
      db.select({ id: user.id }).from(user).where(eq(user.email, email))
    );
    const id = found?.id ?? "";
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
