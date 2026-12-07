import { Auth } from "@avazal/auth";
import { Database } from "@avazal/db/client";
import { user } from "@avazal/db/schema";
import { type Session, signUp } from "@avazal/testing/auth-session";
import { eq } from "drizzle-orm";
import { Effect, Option } from "effect";
import { authSession, signUpAndOpen } from "../worker/worker-harness";

export const userIdOf = (email: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ id: user.id })
        .from(user)
        .where(eq(user.email, email))
        .then(([row]) => row?.id ?? "")
    )
  );

export const post = (session: Session, path: string, body: unknown) =>
  Effect.promise(async () => {
    const response = await session.post(path, body);
    const text = await response.text();
    return {
      status: response.status,
      body: text === "" ? undefined : JSON.parse(text),
    };
  });

export const owned = (email: string) =>
  Effect.gen(function* () {
    const session = yield* authSession;
    const opened = yield* signUpAndOpen(session, email);
    const organizationId = Option.match(opened, {
      onNone: () => "",
      onSome: (found): string => found.organizationId,
    });
    return { session, organizationId, userId: yield* userIdOf(email) };
  });

export const joined = (
  organizationId: string,
  email: string,
  role: "admin" | "member" | "owner"
) =>
  Effect.gen(function* () {
    const auth = yield* Auth;
    const session = yield* authSession;
    yield* signUp(session, email);
    const userId = yield* userIdOf(email);
    const added = yield* Effect.promise(() =>
      auth.api.addMember({ body: { userId, organizationId, role } })
    );
    yield* post(session, "/api/auth/organization/set-active", {
      organizationId,
    });
    return { session, userId, memberId: added?.id ?? "" };
  });
