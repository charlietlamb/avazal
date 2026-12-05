import { githubInstallationRepositories } from "@avazal/config/github-app";
import type { LedgerDatabase } from "@avazal/ledger/db/ledger-database";
import {
  badRequest,
  doorRefusals,
  refusal,
} from "@avazal/ledger/intake/door-route";
import { GithubScope } from "@avazal/ledger/schema/github-scope";
import {
  chooseGithubRepo,
  recordingGithubRepos,
  setGithubScope,
} from "@avazal/ledger/sources/github/install/github-repo-choice";
import {
  HttpRouter,
  HttpServerRequest,
  HttpServerResponse,
} from "@effect/platform";
import { Effect, Option, type Redacted, Schema } from "effect";
import { InstallationId } from "./github-setup";
import { asAdmin, asWriter } from "./ledger-writer";

const GITHUB_REPOS_LIST_PATH = "/v1/sources.github.repos.list";
const GITHUB_REPOS_SET_PATH = "/v1/sources.github.repos.set";
const GITHUB_SCOPE_SET_PATH = "/v1/sources.github.scope.set";

interface App {
  readonly apiOrigin: string;
  readonly id: string;
  readonly key: Redacted.Redacted<string>;
}

const ListBody = Schema.Struct({ installationId: InstallationId });
const SetBody = Schema.Struct({
  installationId: InstallationId,
  repo: Schema.String.pipe(Schema.pattern(/^[1-9]\d{0,18}$/)),
  selected: Schema.Boolean,
});
const ScopeBody = Schema.Struct({
  installationId: InstallationId,
  scope: GithubScope,
});

const notFound = refusal(404, { error: "not_found" });
const sessionOnly = refusal(403, { error: "session_required" });

const refusals = Effect.catchTags({
  ParseError: badRequest,
  RequestError: doorRefusals.RequestError,
  GithubAccessDenied: () =>
    Effect.succeed(refusal(502, { error: "github_refused" })),
  GithubProviderUnavailable: () =>
    Effect.succeed(refusal(502, { error: "github_unreachable" })),
  StoreUnavailable: doorRefusals.StoreUnavailable,
});

export const githubRepoRoutes = (
  app: App,
  db: typeof LedgerDatabase.Service
) => {
  const accessible = (installationId: string) =>
    githubInstallationRepositories(app, installationId, app.apiOrigin);

  const list = asWriter((caller) =>
    Effect.gen(function* () {
      if (caller.credential !== "session") {
        return sessionOnly;
      }
      const { installationId } =
        yield* HttpServerRequest.schemaBodyJson(ListBody);
      const recording = yield* recordingGithubRepos(
        db,
        caller.orgId,
        installationId
      );
      if (Option.isNone(recording)) {
        return notFound;
      }
      const repositories = yield* accessible(installationId);
      return HttpServerResponse.unsafeJson(
        {
          items: repositories.map((repo) => ({
            id: String(repo.id),
            name: repo.name,
            selected: recording.value.repos.has(String(repo.id)),
            ...(repo.pushed_at ? { pushedAt: repo.pushed_at } : {}),
          })),
          scope: recording.value.scope,
        },
        { headers: { "cache-control": "no-store" } }
      );
    }).pipe(refusals)
  );

  const set = asAdmin((caller) =>
    Effect.gen(function* () {
      if (caller.credential !== "session") {
        return refusal(403, { error: "session_admin_required" });
      }
      const choice = yield* HttpServerRequest.schemaBodyJson(SetBody);
      if (choice.selected) {
        const repositories = yield* accessible(choice.installationId);
        if (!repositories.some(({ id }) => String(id) === choice.repo)) {
          return notFound;
        }
      }
      const chosen = yield* chooseGithubRepo(
        db,
        { orgId: caller.orgId, userId: caller.principal },
        choice
      );
      return chosen ? HttpServerResponse.empty({ status: 204 }) : notFound;
    }).pipe(refusals)
  );

  const scope = asAdmin((caller) =>
    Effect.gen(function* () {
      if (caller.credential !== "session") {
        return refusal(403, { error: "session_admin_required" });
      }
      const body = yield* HttpServerRequest.schemaBodyJson(ScopeBody);
      const saved = yield* setGithubScope(
        db,
        caller.orgId,
        body.installationId,
        body.scope
      );
      return saved ? HttpServerResponse.empty({ status: 204 }) : notFound;
    }).pipe(refusals)
  );

  return HttpRouter.empty.pipe(
    HttpRouter.post(GITHUB_REPOS_LIST_PATH, list),
    HttpRouter.post(GITHUB_REPOS_SET_PATH, set),
    HttpRouter.post(GITHUB_SCOPE_SET_PATH, scope)
  );
};
