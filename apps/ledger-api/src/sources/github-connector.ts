import { githubInstallationRepositories } from "@avazal/config/github-app";
import { LEDGER_GITHUB_SETUP_PATH } from "@avazal/config/github-ledger-oauth";
import type { SourceConnectorsShape } from "@avazal/ledger/api/sources/source-connectors";
import { found, notFound } from "@avazal/ledger/api/sources/source-guards";
import { LedgerDatabase } from "@avazal/ledger/db/ledger-database";
import { ProviderUnreachable } from "@avazal/ledger/intake/intake-errors";
import { PersonRequired } from "@avazal/ledger/schema/api-errors";
import {
  canReverifyGithub,
  disconnectGithub,
  githubInstallationOf,
} from "@avazal/ledger/sources/github/install/github-connections";
import { issueGithubState } from "@avazal/ledger/sources/github/install/github-flow";
import {
  recordingGithubRepos,
  saveGithubRepos,
  setGithubScope,
} from "@avazal/ledger/sources/github/install/github-repo-choice";
import { NotChoosable } from "@avazal/ledger/sources/slack/targets/choice";
import { Effect, Option } from "effect";
import { githubSetupConfig } from "../routes/github-setup";
import { githubDetails } from "./github-details";

const unreachable = new ProviderUnreachable({
  hint: "GitHub didn't answer. Try again in a minute.",
});

export const makeGithubConnector = Effect.gen(function* () {
  const db = yield* LedgerDatabase;
  const setup = yield* githubSetupConfig;
  const installationOf = (orgId: string, sourceId: string) =>
    Effect.flatMap(githubInstallationOf(db, orgId, sourceId), found);
  const withInstallation =
    <A>(
      run: (orgId: string, installationId: string) => Effect.Effect<boolean, A>
    ) =>
    (orgId: string, sourceId: string) =>
      Effect.flatMap(githubInstallationOf(db, orgId, sourceId), (id) =>
        Option.isSome(id) ? run(orgId, id.value) : Effect.succeed(false)
      );
  const reachable = (installationId: string) =>
    Option.match(setup, {
      onNone: () => Effect.fail(unreachable),
      onSome: ({ app }) =>
        githubInstallationRepositories(app, installationId, app.apiOrigin).pipe(
          Effect.catchTags({
            GithubAccessDenied: () => Effect.fail(unreachable),
            GithubProviderUnavailable: () => Effect.fail(unreachable),
          })
        ),
    });

  const connector: SourceConnectorsShape["github"] = {
    available: Option.isSome(setup),
    connect: (caller, sourceId) =>
      Effect.gen(function* () {
        const { app, oauth } = yield* Effect.orDie(setup);
        if (caller.sessionId === undefined) {
          return yield* new PersonRequired({
            hint: "Connect GitHub from Sources in the Avazal web app.",
          });
        }
        const reconnect =
          sourceId === undefined
            ? undefined
            : yield* installationOf(caller.orgId, sourceId);
        if (
          reconnect !== undefined &&
          !(yield* canReverifyGithub(db, caller.orgId, reconnect))
        ) {
          return yield* notFound;
        }
        const state = yield* issueGithubState(db, {
          orgId: caller.orgId,
          userId: caller.principal,
          sessionId: caller.sessionId,
        });
        if (reconnect !== undefined) {
          return new URL(
            `${LEDGER_GITHUB_SETUP_PATH}?${new URLSearchParams({ state, installation_id: reconnect })}`,
            oauth.siteOrigin
          ).href;
        }
        const install = new URL(
          `/apps/${app.slug}/installations/new`,
          oauth.webOrigin
        );
        install.searchParams.set("state", state);
        return install.href;
      }),
    details: ({ orgId }) => githubDetails(db, orgId),
    disconnect: ({ orgId }, sourceId) =>
      withInstallation((org, id) => disconnectGithub(db, org, id))(
        orgId,
        sourceId
      ),
    setScope: (orgId, sourceId, scope) =>
      withInstallation((org, id) => setGithubScope(db, org, id, scope))(
        orgId,
        sourceId
      ),
    targets: {
      adminOnly: true,
      list: ({ orgId }, sourceId) =>
        Effect.gen(function* () {
          const installationId = yield* installationOf(orgId, sourceId);
          const recording = yield* Effect.flatMap(
            recordingGithubRepos(db, orgId, installationId),
            found
          );
          const repositories = yield* reachable(installationId);
          return {
            items: repositories.map((repo) => ({
              id: String(repo.id),
              name: repo.name,
              recorded: recording.repos.has(String(repo.id)),
              ...(repo.pushed_at ? { pushedAt: repo.pushed_at } : {}),
            })),
            nextCursor: null,
          };
        }),
      set: (caller, sourceId, ids) =>
        Effect.gen(function* () {
          const installationId = yield* installationOf(caller.orgId, sourceId);
          const granted = new Set(
            (yield* reachable(installationId)).map(({ id }) => String(id))
          );
          if (!ids.every((id) => granted.has(id))) {
            return yield* new NotChoosable({
              hint: "Only repos the GitHub App can see can be recorded. Add them to the installation on GitHub first.",
            });
          }
          if (
            !(yield* saveGithubRepos(
              db,
              { orgId: caller.orgId, userId: caller.principal },
              installationId,
              ids
            ))
          ) {
            return yield* notFound;
          }
        }),
    },
  };
  return connector;
});
