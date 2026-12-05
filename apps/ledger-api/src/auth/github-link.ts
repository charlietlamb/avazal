import { Effect, Option, Redacted, Schema } from "effect";
import { LEDGER_GITHUB_PROVIDER_ID } from "./github-provider";
import type { LedgerAuth } from "./ledger-auth";

const providerId = LEDGER_GITHUB_PROVIDER_ID;

const PendingLink = Schema.parseJson(
  Schema.Struct({
    errorURL: Schema.String,
    link: Schema.Struct({ userId: Schema.String }),
  })
);

export const githubLink = (auth: typeof LedgerAuth.Service) => {
  const forget = (userId: string) =>
    Effect.tryPromise(async () => {
      const { internalAdapter } = await auth.$context;
      const accounts = await internalAdapter.findAccounts(userId);
      for (const account of accounts) {
        if (account.providerId === providerId) {
          await internalAdapter.deleteAccount(account.id);
        }
      }
    }).pipe(Effect.withSpan("LedgerGithub.forget"));

  return {
    forget,
    authorize: (userId: string, headers: Headers, returnTo: string) =>
      forget(userId).pipe(
        Effect.zipRight(
          Effect.tryPromise(() =>
            auth.api.oAuth2LinkAccount({
              headers,
              body: {
                providerId,
                callbackURL: returnTo,
                errorCallbackURL: returnTo,
              },
              returnHeaders: true,
            })
          )
        ),
        Effect.map(({ headers: set, response }) => {
          const redirect = new Headers({ location: response.url });
          for (const cookie of set.getSetCookie()) {
            redirect.append("set-cookie", cookie);
          }
          return new Response(null, { status: 302, headers: redirect });
        }),
        Effect.withSpan("LedgerGithub.authorize")
      ),
    pending: (state: string) =>
      Effect.tryPromise(async () => {
        const { internalAdapter } = await auth.$context;
        return await internalAdapter.findVerificationValue(state);
      }).pipe(
        Effect.map((stored) =>
          Option.fromNullable(stored).pipe(
            Option.flatMap(({ value }) =>
              Schema.decodeUnknownOption(PendingLink)(value)
            ),
            Option.map(({ errorURL, link }) => ({
              returnTo: errorURL,
              userId: link.userId,
            }))
          )
        ),
        Effect.withSpan("LedgerGithub.pending")
      ),
    complete: (query: Record<string, string>, headers: Headers) =>
      Effect.tryPromise(() =>
        auth.api.oAuth2Callback({
          params: { providerId },
          query,
          headers,
          asResponse: true,
        })
      ).pipe(Effect.withSpan("LedgerGithub.complete")),
    token: (headers: Headers) =>
      Effect.tryPromise(() =>
        auth.api.getAccessToken({ headers, body: { providerId } })
      ).pipe(
        Effect.map(({ accessToken }) => Redacted.make(accessToken)),
        Effect.withSpan("LedgerGithub.token")
      ),
  };
};
