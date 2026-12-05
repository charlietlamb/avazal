import { githubWebhookSecret } from "@avazal/config/github-app";
import { LedgerDatabase } from "@avazal/ledger/db/ledger-database";
import {
  badRequest,
  doorRefusals,
  refusal,
} from "@avazal/ledger/intake/door-route";
import {
  disconnectGithub,
  makeGithubConnections,
} from "@avazal/ledger/sources/github/install/github-connections";
import { makeGithubDoor } from "@avazal/ledger/sources/github/install/github-door";
import { backfillGithubIdentities } from "@avazal/ledger/sources/github/install/github-identity";
import {
  HttpRouter,
  HttpServerRequest,
  HttpServerResponse,
} from "@effect/platform";
import { Effect, Option, Schema } from "effect";
import { Callers } from "../auth/callers";
import { LedgerAuth } from "../auth/ledger-auth";
import { githubRepoRoutes } from "./github-repos";
import {
  githubBrowserRoutes,
  githubSetupConfig,
  InstallationId,
} from "./github-setup";
import { asAdmin, asWriter } from "./ledger-writer";

const manageGithub = {
  User: () => "/settings/installations",
  Organization: (account: string) =>
    `/organizations/${encodeURIComponent(account)}/settings/installations`,
  Enterprise: (account: string) =>
    `/enterprises/${encodeURIComponent(account)}/settings/installations`,
};

export const makeGithubRoutes = Effect.gen(function* () {
  const callers = yield* Callers;
  const githubConnections = yield* makeGithubConnections;
  const auth = yield* LedgerAuth;
  const db = yield* LedgerDatabase;
  const config = Option.all({
    setup: yield* githubSetupConfig.pipe(
      Effect.catchAll(() =>
        Effect.as(
          Effect.logWarning("Ledger GitHub setup configuration is invalid"),
          Option.none()
        )
      )
    ),
    secret: yield* githubWebhookSecret,
  });
  const status = asWriter((caller) =>
    Effect.gen(function* () {
      if (caller.credential !== "session") {
        return refusal(403, { error: "session_required" });
      }
      yield* backfillGithubIdentities(db, caller.orgId).pipe(
        Effect.catchAll((cause) =>
          Effect.logWarning("ledger github identity backfill failed", cause)
        )
      );
      const rows = yield* githubConnections(db, caller.orgId);
      return HttpServerResponse.unsafeJson(
        {
          configured: Option.isSome(config),
          connections: rows.map((row) => ({
            installationId: row.installation_id,
            account: row.account,
            repositories: row.repositories,
            status: row.status,
            manageUrl: `https://github.com${manageGithub[row.account_type](row.account)}/${row.installation_id}`,
            lastEvent: row.lastEvent,
          })),
        },
        { headers: { "cache-control": "no-store" } }
      );
    }).pipe(Effect.catchTag("StoreUnavailable", doorRefusals.StoreUnavailable))
  );

  const disconnect = asAdmin((caller) =>
    Effect.gen(function* () {
      if (caller.credential !== "session") {
        return refusal(403, { error: "session_admin_required" });
      }
      const { installationId } = yield* HttpServerRequest.schemaBodyJson(
        Schema.Struct({ installationId: InstallationId })
      );
      return (yield* disconnectGithub(db, caller.orgId, installationId))
        ? HttpServerResponse.empty({ status: 204 })
        : refusal(404, { error: "not_found" });
    }).pipe(
      Effect.catchTags({
        ParseError: badRequest,
        RequestError: doorRefusals.RequestError,
        StoreUnavailable: doorRefusals.StoreUnavailable,
      })
    )
  );

  const installed = Option.isSome(config)
    ? githubBrowserRoutes(config.value.setup, auth).pipe(
        HttpRouter.provideService(LedgerDatabase, db),
        HttpRouter.concat(githubRepoRoutes(config.value.setup.app, db))
      )
    : HttpRouter.empty;
  const ports = installed.pipe(
    HttpRouter.post("/v1/github/status", status),
    HttpRouter.post("/v1/github/disconnect", disconnect),
    HttpRouter.provideService(Callers, callers)
  );

  if (Option.isNone(config)) {
    return ports;
  }
  const receive = yield* makeGithubDoor(config.value.secret);
  return ports.pipe(
    HttpRouter.post(
      "/github/events",
      Effect.gen(function* () {
        const request = yield* HttpServerRequest.HttpServerRequest;
        yield* receive({
          headers: request.headers,
          body: new Uint8Array(yield* request.arrayBuffer),
        });
        return HttpServerResponse.empty({ status: 202 });
      }).pipe(Effect.catchTags(doorRefusals))
    )
  );
});
