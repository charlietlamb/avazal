import {
  githubAppConfig,
  githubInstallationRepositories,
  verifyGithubInstallation,
} from "@avazal/config/github-app";
import { githubRequest } from "@avazal/config/github-http";
import { hasGithubInstallationAuthority } from "@avazal/config/github-installation-authority";
import {
  LEDGER_GITHUB_SETUP_PATH,
  LEDGER_GITHUB_STATE_PREFIX,
  ledgerGithubOAuthConfig,
} from "@avazal/config/github-ledger-oauth";
import { LedgerDatabase } from "@avazal/ledger/db/ledger-database";
import {
  badRequest,
  doorRefusals,
  refusal,
} from "@avazal/ledger/intake/door-route";
import {
  bindGithub,
  canReverifyGithub,
} from "@avazal/ledger/sources/github/install/github-connections";
import {
  advanceGithubState,
  consumeGithubState,
  type GithubInstallActor,
  issueGithubState,
} from "@avazal/ledger/sources/github/install/github-flow";
import { assertGithubIdentities } from "@avazal/ledger/sources/github/install/github-identity";
import {
  recordingGithubRepos,
  stopUngrantedGithubRepos,
} from "@avazal/ledger/sources/github/install/github-repo-choice";
import {
  HttpRouter,
  HttpServerRequest,
  HttpServerResponse,
} from "@effect/platform";
import { Effect, Option, Redacted, Schema } from "effect";
import { Callers } from "../auth/callers";
import { githubLink } from "../auth/github-link";
import { LEDGER_GITHUB_CALLBACK_PATH } from "../auth/github-provider";
import type { LedgerAuth } from "../auth/ledger-auth";
import { AUTH_PATH } from "../config";
import { asAdmin } from "./ledger-writer";

export const InstallationId = Schema.String.pipe(
  Schema.pattern(/^[1-9]\d{0,18}$/)
);
const Start = Schema.Struct({
  installationId: Schema.optional(InstallationId),
});
const Setup = Schema.Struct({
  state: Schema.String.pipe(Schema.pattern(/^ledger_[\w-]{43}$/)),
  installation_id: Schema.optional(InstallationId),
  setup_action: Schema.optional(Schema.String),
  error: Schema.optional(Schema.String),
});
const Update = Schema.Struct({
  installation_id: InstallationId,
  setup_action: Schema.Literal("update"),
});
const Callback = Schema.Struct({
  state: Schema.String.pipe(Schema.maxLength(256)),
  code: Schema.optional(Schema.String.pipe(Schema.maxLength(1024))),
  error: Schema.optional(Schema.String),
});
const GithubLogin = Schema.Struct({ login: Schema.NonEmptyString });
const navigationHeaders = {
  "cache-control": "no-store",
  "referrer-policy": "no-referrer",
};
const redirect = (location: string) =>
  HttpServerResponse.redirect(location, { headers: navigationHeaders });
const navigation = (response: Response) =>
  HttpServerResponse.setHeaders(
    HttpServerResponse.fromWeb(response),
    navigationHeaders
  );
const stateless = Effect.map(
  HttpServerRequest.ParsedSearchParams,
  (params) => params.state === undefined
);
const requestHeaders = Effect.map(
  HttpServerRequest.HttpServerRequest,
  (request) => new Headers(request.headers)
);

export const githubSetupConfig = Effect.gen(function* () {
  return Option.all({
    app: yield* githubAppConfig,
    oauth: yield* ledgerGithubOAuthConfig,
  });
});

type Config = Option.Option.Value<
  Effect.Effect.Success<typeof githubSetupConfig>
>;
const forbidden = refusal(403, { error: "session_admin_required" });

const actor = Effect.gen(function* () {
  const callers = yield* Callers;
  const caller = yield* callers.resolve(yield* requestHeaders);
  if (
    caller.credential !== "session" ||
    !caller.sessionId ||
    caller.role === "member"
  ) {
    return Option.none();
  }
  return Option.some<GithubInstallActor>({
    orgId: caller.orgId,
    userId: caller.principal,
    sessionId: caller.sessionId,
  });
});

export const githubBrowserRoutes = (
  { app, oauth }: Config,
  auth: typeof LedgerAuth.Service
) => {
  const link = githubLink(auth);
  const site = (path: string, params: Record<string, string>) => {
    const url = new URL(path, oauth.siteOrigin);
    url.search = new URLSearchParams(params).toString();
    return url.href;
  };
  const finish = (result: string) =>
    redirect(site("/sources", { github: result }));
  const failed = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
    effect.pipe(
      Effect.tapErrorCause((cause) =>
        Effect.logWarning("ledger github setup failed", cause)
      ),
      Effect.catchAll(() => Effect.succeed(finish("failed")))
    );
  const returnsToSetup = (location: string | null | undefined) => {
    if (!(location && URL.canParse(location))) {
      return false;
    }
    const url = new URL(location);
    return (
      url.origin === oauth.siteOrigin &&
      url.pathname === LEDGER_GITHUB_SETUP_PATH &&
      Boolean(
        url.searchParams.get("state")?.startsWith(LEDGER_GITHUB_STATE_PREFIX)
      )
    );
  };

  const verifiedIdentity = (
    db: typeof LedgerDatabase.Service,
    user: GithubInstallActor,
    token: Redacted.Redacted<string>
  ) =>
    githubRequest(
      "/user",
      Redacted.value(token),
      GithubLogin,
      app.apiOrigin
    ).pipe(
      Effect.flatMap(({ login }) =>
        assertGithubIdentities(db, user.orgId, [{ login, userId: user.userId }])
      ),
      Effect.catchAll((cause) =>
        Effect.logWarning("ledger github identity failed", cause)
      )
    );

  const complete = (
    db: typeof LedgerDatabase.Service,
    user: GithubInstallActor,
    {
      installation_id,
      revision,
    }: { readonly installation_id: string | null; readonly revision: string },
    error: string | undefined
  ) =>
    Effect.gen(function* () {
      if (error) {
        return finish(error === "access_denied" ? "cancelled" : "failed");
      }
      if (!installation_id) {
        return finish("failed");
      }
      const token = yield* link.token(yield* requestHeaders);
      const grant = yield* verifyGithubInstallation(
        app,
        installation_id,
        token,
        app.apiOrigin
      );
      if (grant.githubOwnerType === "Enterprise") {
        return finish("failed");
      }
      if (
        !(yield* hasGithubInstallationAuthority(grant, token, app.apiOrigin))
      ) {
        return finish("owner");
      }
      const current = yield* actor;
      if (
        Option.isNone(current) ||
        current.value.orgId !== user.orgId ||
        current.value.userId !== user.userId ||
        current.value.sessionId !== user.sessionId
      ) {
        return finish("failed");
      }
      return yield* bindGithub(db, user, installation_id, revision, grant).pipe(
        Effect.tap((result) =>
          Effect.when(
            verifiedIdentity(db, user, token),
            () => result === "connected"
          )
        ),
        Effect.map((result) =>
          result === "connected"
            ? redirect(
                site("/sources", {
                  github: result,
                  installation: installation_id,
                })
              )
            : finish(result)
        )
      );
    });

  const update = Effect.gen(function* () {
    const { installation_id } =
      yield* HttpServerRequest.schemaSearchParams(Update);
    const callers = yield* Callers;
    const caller = yield* callers.resolve(yield* requestHeaders).pipe(
      Effect.map(Option.some),
      Effect.catchTag("KeyRequired", () => Effect.succeedNone)
    );
    if (Option.isNone(caller)) {
      return redirect(site("/sources", { installation: installation_id }));
    }
    const { credential, orgId, role } = caller.value;
    if (credential !== "session" || role === "member") {
      return finish("failed");
    }
    const db = yield* LedgerDatabase;
    if (
      Option.isNone(yield* recordingGithubRepos(db, orgId, installation_id))
    ) {
      return finish("failed");
    }
    const granted = yield* githubInstallationRepositories(
      app,
      installation_id,
      app.apiOrigin
    );
    const refreshed = yield* stopUngrantedGithubRepos(
      db,
      orgId,
      installation_id,
      new Set(granted.map(({ id }) => String(id)))
    );
    return finish(refreshed ? "updated" : "failed");
  }).pipe(failed);
  const orUpdate = <E, R>(
    handler: Effect.Effect<HttpServerResponse.HttpServerResponse, E, R>
  ) => Effect.if(stateless, { onTrue: () => update, onFalse: () => handler });

  const setup = Effect.flatMap(
    actor,
    Option.match({
      onNone: () => Effect.succeed(finish("failed")),
      onSome: (user) =>
        Effect.gen(function* () {
          const { state, installation_id, setup_action, error } =
            yield* HttpServerRequest.schemaSearchParams(Setup);
          const db = yield* LedgerDatabase;
          if (installation_id && setup_action !== "request") {
            const next = yield* advanceGithubState(
              db,
              user,
              state,
              installation_id
            );
            if (Option.isNone(next)) {
              return finish("failed");
            }
            return navigation(
              yield* link.authorize(
                user.userId,
                yield* requestHeaders,
                site(LEDGER_GITHUB_SETUP_PATH, { state: next.value })
              )
            );
          }
          return yield* Effect.gen(function* () {
            if (setup_action !== "request") {
              const authorized = yield* consumeGithubState(
                db,
                user,
                state,
                "callback"
              );
              if (Option.isSome(authorized)) {
                return yield* complete(db, user, authorized.value, error);
              }
            }
            const consumed = yield* consumeGithubState(
              db,
              user,
              state,
              "setup"
            );
            if (Option.isNone(consumed)) {
              return finish("failed");
            }
            return finish(
              setup_action === "request" ? "approval" : "cancelled"
            );
          }).pipe(Effect.ensuring(Effect.ignore(link.forget(user.userId))));
        }),
    })
  ).pipe(failed);

  const callback = Effect.gen(function* () {
    const input = yield* HttpServerRequest.schemaSearchParams(Callback);
    const [user, pending] = yield* Effect.all([
      actor,
      link.pending(input.state),
    ]);
    if (
      Option.isNone(user) ||
      Option.isNone(pending) ||
      pending.value.userId !== user.value.userId ||
      !returnsToSetup(pending.value.returnTo)
    ) {
      return finish("failed");
    }
    if (input.error || !input.code) {
      const url = new URL(pending.value.returnTo);
      url.searchParams.set("error", input.error ?? "failed");
      return redirect(url.href);
    }
    const response = yield* link.complete(
      { state: input.state, code: input.code },
      yield* requestHeaders
    );
    return returnsToSetup(response.headers.get("location"))
      ? navigation(response)
      : finish("failed");
  }).pipe(failed);

  return HttpRouter.empty.pipe(
    HttpRouter.post(
      "/v1/github/start",
      asAdmin((caller) =>
        Effect.gen(function* () {
          if (caller.credential !== "session" || !caller.sessionId) {
            return forbidden;
          }
          const { installationId } =
            yield* HttpServerRequest.schemaBodyJson(Start);
          const db = yield* LedgerDatabase;
          if (
            installationId &&
            !(yield* canReverifyGithub(db, caller.orgId, installationId))
          ) {
            return refusal(404, { error: "not_found" });
          }
          const state = yield* issueGithubState(db, {
            orgId: caller.orgId,
            userId: caller.principal,
            sessionId: caller.sessionId,
          });
          const install = new URL(
            `/apps/${app.slug}/installations/new`,
            oauth.webOrigin
          );
          install.searchParams.set("state", state);
          return HttpServerResponse.unsafeJson(
            {
              url: installationId
                ? `${LEDGER_GITHUB_SETUP_PATH}?${new URLSearchParams({
                    state,
                    installation_id: installationId,
                  })}`
                : install.href,
            },
            { headers: navigationHeaders }
          );
        }).pipe(
          Effect.catchTags({
            ParseError: badRequest,
            RequestError: doorRefusals.RequestError,
            StoreUnavailable: doorRefusals.StoreUnavailable,
          })
        )
      )
    ),
    HttpRouter.get(LEDGER_GITHUB_SETUP_PATH, orUpdate(setup)),
    HttpRouter.get(
      `${AUTH_PATH}${LEDGER_GITHUB_CALLBACK_PATH}`,
      orUpdate(callback)
    )
  );
};
