import { AuthConfig } from "@avazal/auth/config";
import { Connections } from "@avazal/auth/connections/connections";
import { GITHUB_CONNECT_PROVIDER_ID } from "@avazal/auth/connections/github-provider";
import { Database } from "@avazal/db/client";
import { permits } from "@avazal/schema/access/org-permissions";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import {
  HttpApiBuilder,
  HttpApiError,
  HttpServerResponse,
} from "@effect/platform";
import { Clock, Effect, Option } from "effect";
import {
  githubApiOrigin,
  githubAppConfig,
  verifyGithubInstallation,
} from "./github-app";
import { githubCandidates } from "./github-candidates";
import { githubInstallStore } from "./github-install-store";
import { workDevelopmentStore } from "./work-development-store";

const INSTALL_INTENT_TTL = 20 * 60 * 1000;
const actor = Effect.gen(function* () {
  const { agent, sessionId, organizationId, userId, role } =
    yield* CurrentMember;
  if (agent || !sessionId || !permits(role, { connection: ["connect"] })) {
    return yield* new HttpApiError.Forbidden();
  }
  return { sessionId, organizationId, userId };
});
const now = Effect.map(
  Clock.currentTimeMillis,
  (milliseconds) => new Date(milliseconds)
);

export const GithubWorkApiLive = HttpApiBuilder.group(
  AvazalApi,
  "githubWork",
  (handlers) =>
    Effect.gen(function* () {
      const db = yield* Database;
      const store = githubInstallStore(db);
      const developments = workDevelopmentStore(db);
      const authConfig = yield* AuthConfig;
      const app = yield* githubAppConfig;
      const githubOrigin = yield* githubApiOrigin;
      const connections = yield* Connections;
      const configured =
        Option.isSome(app) && authConfig.githubConnect !== undefined;
      const getApp =
        Option.isSome(app) && authConfig.githubConnect
          ? Effect.succeed(app.value)
          : Effect.fail(new HttpApiError.ServiceUnavailable());
      const onlyLinkedAccount = (userId: string) =>
        Effect.flatMap(store.link(userId), (accounts) => {
          const [account] = accounts;
          return accounts.length === 1 && account
            ? Effect.succeed(account.accountId)
            : Effect.fail(new HttpApiError.Forbidden());
        });

      return handlers
        .handle("status", () =>
          Effect.gen(function* () {
            const { organizationId } = yield* actor;
            return {
              configured,
              installations: yield* store.count(organizationId),
            };
          }).pipe(Effect.withSpan("GitHubWork.status"))
        )
        .handle("candidates", () =>
          Effect.gen(function* () {
            const { organizationId } = yield* CurrentMember;
            if (Option.isNone(app)) {
              return [];
            }
            return yield* githubCandidates(
              app.value,
              githubOrigin,
              yield* developments.listGrants(organizationId)
            );
          }).pipe(Effect.withSpan("GitHubWork.candidates"))
        )
        .handle("begin", () =>
          Effect.gen(function* () {
            const who = yield* actor;
            yield* getApp;
            const accounts = yield* store.link(who.userId);
            if (accounts.length > 1) {
              return yield* new HttpApiError.Conflict();
            }
            const issued = yield* Clock.currentTimeMillis;
            const state = yield* store.begin(
              who,
              new Date(issued + INSTALL_INTENT_TTL)
            );
            if (!state) {
              return yield* new HttpApiError.ServiceUnavailable();
            }
            return {
              next: `/v1/work/connections/github/install?state=${state}`,
              linkAccount: accounts.length === 0,
            };
          }).pipe(Effect.withSpan("GitHubWork.begin"))
        )
        .handle("install", ({ urlParams: { state } }) =>
          Effect.gen(function* () {
            const who = yield* actor;
            const config = yield* getApp;
            const accountId = yield* onlyLinkedAccount(who.userId);
            if (!(yield* store.prepare(who, state, yield* now, accountId))) {
              return yield* new HttpApiError.Forbidden();
            }
            const install = new URL(
              `https://github.com/apps/${config.slug}/installations/new`
            );
            install.searchParams.set("state", state);
            return HttpServerResponse.redirect(install.toString(), {
              status: 302,
              headers: {
                "cache-control": "no-store",
                "referrer-policy": "no-referrer",
              },
            });
          }).pipe(Effect.withSpan("GitHubWork.install"))
        )
        .handle("setup", ({ urlParams: { state, installation_id } }) => {
          const confirm = new URL(
            "/v1/work/connections/github/confirm",
            authConfig.url
          );
          confirm.searchParams.set("state", state);
          confirm.searchParams.set("installation_id", installation_id);
          return Effect.succeed(
            HttpServerResponse.redirect(confirm.href, {
              status: 302,
              headers: {
                "cache-control": "no-store",
                "referrer-policy": "no-referrer",
              },
            })
          );
        })
        .handle(
          "confirm",
          ({ urlParams: { state, installation_id: installationId } }) =>
            Effect.gen(function* () {
              const who = yield* actor;
              const config = yield* getApp;
              const accountId = yield* onlyLinkedAccount(who.userId);
              if (!(yield* store.ready(who, state, yield* now, accountId))) {
                return yield* new HttpApiError.Forbidden();
              }
              const token = yield* connections
                .accessToken({
                  accountId,
                  providerId: GITHUB_CONNECT_PROVIDER_ID,
                  userId: who.userId,
                })
                .pipe(Effect.mapError(() => new HttpApiError.Forbidden()));
              const grant = yield* verifyGithubInstallation(
                config,
                installationId,
                token,
                githubOrigin
              );
              const result = yield* store.bind(
                who,
                state,
                yield* now,
                accountId,
                installationId,
                grant
              );
              if (result === "forbidden") {
                return yield* new HttpApiError.Forbidden();
              }
              if (result === "conflict") {
                return yield* new HttpApiError.Conflict();
              }
              return HttpServerResponse.redirect(
                new URL("/settings/organization", authConfig.url).href,
                {
                  status: 302,
                  headers: {
                    "cache-control": "no-store",
                    "referrer-policy": "no-referrer",
                  },
                }
              );
            }).pipe(Effect.withSpan("GitHubWork.setup"))
        );
    })
);
