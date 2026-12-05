import {
  githubAppConfig,
  verifyGithubInstallation,
} from "@avazal/config/github-app";
import { hasGithubInstallationAuthority } from "@avazal/config/github-installation-authority";
import {
  exchangeGithubLedgerCode,
  githubLedgerAuthorizationUrl,
  githubPkceVerifier,
  LEDGER_GITHUB_CALLBACK_PATH,
  LEDGER_GITHUB_SETUP_PATH,
  ledgerGithubOAuthConfig,
} from "@avazal/config/github-ledger-oauth";
import { LedgerDatabase } from "@avazal/ledger/db/ledger-database";
import { doorRefusals, refusal } from "@avazal/ledger/intake/door-route";
import {
  bindGithub,
  canReverifyGithub,
  hasManualGithub,
} from "@avazal/ledger/sources/github/install/github-connections";
import {
  advanceGithubState,
  consumeGithubState,
  type GithubInstallActor,
  issueGithubState,
} from "@avazal/ledger/sources/github/install/github-flow";
import {
  HttpRouter,
  HttpServerRequest,
  HttpServerResponse,
} from "@effect/platform";
import { Effect, Option, Schema } from "effect";
import { Callers } from "../auth/callers";
import { asAdmin } from "./ledger-writer";

export const InstallationId = Schema.String.pipe(
  Schema.pattern(/^[1-9]\d{0,18}$/)
);
const Start = Schema.Struct({
  installationId: Schema.optional(InstallationId),
});
const State = Schema.String.pipe(Schema.pattern(/^ledger_[\w-]{43}$/));
const Setup = Schema.Struct({
  state: State,
  installation_id: Schema.optional(InstallationId),
  setup_action: Schema.optional(Schema.String),
});
const Callback = Schema.Struct({
  state: State,
  code: Schema.optional(Schema.String.pipe(Schema.maxLength(1024))),
  error: Schema.optional(Schema.String),
});
const navigationHeaders = {
  "cache-control": "no-store",
  "referrer-policy": "no-referrer",
};
const redirect = (location: string) =>
  HttpServerResponse.redirect(location, { headers: navigationHeaders });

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
  const request = yield* HttpServerRequest.HttpServerRequest;
  const callers = yield* Callers;
  const caller = yield* callers.resolve(new Headers(request.headers));
  if (
    caller.credential !== "session" ||
    !caller.sessionId ||
    caller.role === "member"
  ) {
    return Option.none();
  }
  return Option.some({
    orgId: caller.orgId,
    userId: caller.principal,
    sessionId: caller.sessionId,
  });
});

export const githubBrowserRoutes = ({ app, oauth }: Config) => {
  const finish = (result: string) =>
    redirect(new URL(`/sources?github=${result}`, oauth.siteOrigin).href);
  const browser = <E, R>(
    handle: (
      user: NonNullable<
        Option.Option.Value<Effect.Effect.Success<typeof actor>>
      >
    ) => Effect.Effect<HttpServerResponse.HttpServerResponse, E, R>
  ) =>
    Effect.flatMap(
      actor,
      Option.match({
        onNone: () => Effect.succeed(finish("failed")),
        onSome: handle,
      })
    ).pipe(Effect.catchAll(() => Effect.succeed(finish("failed"))));

  const authorization = (
    db: typeof LedgerDatabase.Service,
    user: GithubInstallActor,
    state: string,
    id: string
  ) => {
    const verifier = githubPkceVerifier();
    return advanceGithubState(db, user, state, id, verifier).pipe(
      Effect.map(
        Option.map((next) =>
          githubLedgerAuthorizationUrl(oauth, { state: next, verifier })
        )
      )
    );
  };

  const setup = browser((user) =>
    Effect.gen(function* () {
      const { state, installation_id, setup_action } =
        yield* HttpServerRequest.schemaSearchParams(Setup);
      const db = yield* LedgerDatabase;
      if (setup_action === "request" || !installation_id) {
        const consumed = yield* consumeGithubState(db, user, state, "setup");
        if (Option.isNone(consumed)) {
          return finish("failed");
        }
        return finish(setup_action === "request" ? "approval" : "cancelled");
      }
      const url = yield* authorization(db, user, state, installation_id);
      return Option.isSome(url) ? redirect(url.value) : finish("failed");
    })
  );

  const callback = browser((user) =>
    Effect.gen(function* () {
      const input = yield* HttpServerRequest.schemaSearchParams(Callback);
      const db = yield* LedgerDatabase;
      const consumed = yield* consumeGithubState(
        db,
        user,
        input.state,
        "callback"
      );
      if (Option.isNone(consumed)) {
        return finish("failed");
      }
      if (input.error === "access_denied") {
        return finish("cancelled");
      }
      const { installation_id, verifier, revision } = consumed.value;
      if (!input.code || input.error || !installation_id || !verifier) {
        return finish("failed");
      }

      const token = yield* exchangeGithubLedgerCode(oauth, {
        code: input.code,
        verifier,
      });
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
      return finish(
        yield* bindGithub(db, user, installation_id, revision, grant)
      );
    })
  );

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
          if (yield* hasManualGithub(db, caller.orgId)) {
            return refusal(409, { error: "manual_webhooks_enabled" });
          }
          if (
            installationId &&
            !(yield* canReverifyGithub(db, caller.orgId, installationId))
          ) {
            return refusal(404, { error: "not_found" });
          }
          const user = {
            orgId: caller.orgId,
            userId: caller.principal,
            sessionId: caller.sessionId,
          };
          const state = yield* issueGithubState(db, user);
          if (installationId) {
            const url = yield* authorization(db, user, state, installationId);
            return Option.isSome(url)
              ? HttpServerResponse.unsafeJson(
                  { url: url.value },
                  { headers: navigationHeaders }
                )
              : refusal(503, { error: "setup_unavailable" });
          }
          const url = new URL(
            `/apps/${app.slug}/installations/new`,
            oauth.webOrigin
          );
          url.searchParams.set("state", state);
          return HttpServerResponse.unsafeJson(
            { url: url.href },
            { headers: navigationHeaders }
          );
        }).pipe(
          Effect.catchTags({
            ParseError: () =>
              Effect.succeed(refusal(400, { error: "bad_request" })),
            RequestError: doorRefusals.RequestError,
            StoreUnavailable: doorRefusals.StoreUnavailable,
          })
        )
      )
    ),
    HttpRouter.get(LEDGER_GITHUB_SETUP_PATH, setup),
    HttpRouter.get(LEDGER_GITHUB_CALLBACK_PATH, callback)
  );
};
