import { Auth } from "@avazal/auth";
import { createAuthEndpoint } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { Effect, Runtime } from "effect";
import { ensureTestOrg } from "../../dev/seed/test-org";

export const DEV_SIGN_IN_PATH = "/api/dev/sign-in";

const SEED_FAILED =
  "Could not prepare the test org. Run `bun run db:seed` and check the server logs.";

export const makeDevSignIn = Effect.gen(function* () {
  const auth = yield* Auth;
  const runtime =
    yield* Effect.runtime<Effect.Effect.Context<typeof ensureTestOrg>>();
  const seeding = yield* Effect.makeSemaphore(1);
  const ensure = () =>
    Runtime.runPromise(runtime)(seeding.withPermits(1)(ensureTestOrg));

  const signIn = createAuthEndpoint(
    "/dev/sign-in",
    { method: "POST" },
    async (ctx) => {
      const { userId } = await ensure();
      const user = await ctx.context.internalAdapter.findUserById(userId);
      if (!user) {
        throw ctx.error("NOT_FOUND", { message: "test user missing" });
      }
      const session = await ctx.context.internalAdapter.createSession(userId);
      await setSessionCookie(ctx, { session, user });
      return ctx.json({ redirectTo: "/" });
    }
  );

  return (request: Request) =>
    Runtime.runPromise(runtime)(
      Effect.tryPromise(() =>
        auth.$context.then((context) =>
          signIn({
            method: "POST",
            request,
            headers: request.headers,
            asResponse: true,
            context: { ...context },
          })
        )
      ).pipe(
        Effect.catchAllCause((cause) =>
          Effect.logError("dev sign-in failed", cause).pipe(
            Effect.as(Response.json({ error: SEED_FAILED }, { status: 503 }))
          )
        )
      )
    );
});
