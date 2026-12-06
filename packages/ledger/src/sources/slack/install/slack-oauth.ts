import { slackApiUrl } from "@avazal/config";
import { HttpApiSchema } from "@effect/platform";
import { Context, Effect, Layer, Option, Redacted, Schema } from "effect";
import { LedgerDatabase } from "../../../db/ledger-database";
import type { SourceQuotaReached } from "../../../intake/intake-errors";
import { IntakeStore } from "../../../intake/store/intake-store";
import type { StoreUnavailable } from "../../../schema/errors";
import type { SourceId } from "../../../schema/ids";
import { SlackApi, SlackApiError, type SlackFailure } from "../api/slack-api";
import { oauthAccess } from "../api/slack-methods";
import { SlackApp } from "../slack-app";
import { BOT_SCOPES } from "../slack-scopes";
import type { InstallRow } from "../store/install-repository";
import { type InstallInput, SlackInstalls } from "../store/slack-installs";
import { assertSlackInstaller } from "./slack-identity";

const AUTHORIZE_PATH = "/oauth/v2/authorize";

export class StateRejected extends Schema.TaggedError<StateRejected>()(
  "StateRejected",
  { hint: Schema.String },
  HttpApiSchema.annotations({ status: 400 })
) {}

export class WorkspaceClaimed extends Schema.TaggedError<WorkspaceClaimed>()(
  "WorkspaceClaimed",
  { hint: Schema.String },
  HttpApiSchema.annotations({ status: 409 })
) {}

export interface Installed {
  readonly orgId: string;
  readonly reinstall: boolean;
  readonly sourceId: SourceId;
}

export class SlackOAuth extends Context.Tag("@avazal/ledger/SlackOAuth")<
  SlackOAuth,
  {
    readonly start: (
      orgId: string,
      adminId: string
    ) => Effect.Effect<string, StoreUnavailable>;
    readonly callback: (grant: {
      readonly code: string;
      readonly state: string;
      readonly orgId: string;
      readonly userId: string;
    }) => Effect.Effect<
      Installed,
      | StateRejected
      | WorkspaceClaimed
      | SlackFailure
      | StoreUnavailable
      | SourceQuotaReached
    >;
  }
>() {}

export const SlackOAuthLive = Layer.effect(
  SlackOAuth,
  Effect.gen(function* () {
    const app = yield* SlackApp;
    const api = yield* SlackApi;
    const installs = yield* SlackInstalls;
    const store = yield* IntakeStore;
    const db = yield* LedgerDatabase;
    const authorizeUrl = new URL(AUTHORIZE_PATH, yield* slackApiUrl).href;

    const place = (
      orgId: string,
      adminId: string,
      owner: Option.Option<InstallRow>,
      install: InstallInput,
      { name }: { readonly name: string }
    ) =>
      Effect.gen(function* () {
        const fresh = Effect.tap(
          store.createSource(orgId, {
            kind: "slack",
            name,
            createdBy: adminId,
            secrets: [],
          }),
          (sourceId) => installs.save(orgId, sourceId, install)
        ).pipe(Effect.catchTag("GithubAppActive", Effect.die));
        if (Option.isNone(owner)) {
          return { orgId, sourceId: yield* fresh, reinstall: false };
        }
        const reattached = yield* installs.save(
          orgId,
          owner.value.source_id,
          install
        );
        return reattached
          ? { orgId, sourceId: owner.value.source_id, reinstall: true }
          : { orgId, sourceId: yield* fresh, reinstall: false };
      });

    return SlackOAuth.of({
      start: (orgId, adminId) =>
        installs.issueState(orgId, adminId).pipe(
          Effect.map((state) => {
            const url = new URL(authorizeUrl);
            url.searchParams.set("client_id", app.clientId);
            url.searchParams.set("scope", BOT_SCOPES.join(","));
            url.searchParams.set("redirect_uri", app.redirectUri);
            url.searchParams.set("state", state);
            return url.toString();
          }),
          Effect.withSpan("SlackOAuth.start")
        ),

      callback: ({ code, state, orgId: callerOrg, userId }) =>
        Effect.gen(function* () {
          const claimed = yield* installs.consumeState(state);
          if (
            Option.isNone(claimed) ||
            claimed.value.orgId !== callerOrg ||
            claimed.value.adminId !== userId
          ) {
            return yield* new StateRejected({
              hint: "Start the install again from Sources",
            });
          }
          const { orgId, adminId } = claimed.value;
          const grant = yield* oauthAccess({
            clientId: app.clientId,
            clientSecret: app.clientSecret,
            code,
            redirectUri: app.redirectUri,
          }).pipe(Effect.provideService(SlackApi, api));
          const workspaceKey = yield* Effect.fromNullable(
            (grant.is_enterprise_install ? grant.enterprise?.id : undefined) ??
              grant.team?.id ??
              grant.enterprise?.id
          ).pipe(
            Effect.mapError(
              () =>
                new SlackApiError({
                  method: "oauth.v2.access",
                  code: "missing_workspace",
                })
            )
          );
          const owner = yield* installs.owner(workspaceKey);
          if (Option.isSome(owner) && owner.value.org_id !== orgId) {
            return yield* new WorkspaceClaimed({
              hint: "Another ledger org already records this Slack workspace",
            });
          }
          const install = {
            apiAppId: grant.app_id,
            botToken: Redacted.make(grant.access_token),
            botUserId: grant.bot_user_id,
            enterpriseId: grant.enterprise?.id,
            installedBy: adminId,
            isEnterpriseInstall: grant.is_enterprise_install,
            scopes: grant.scope.split(","),
            teamId: grant.team?.id ?? workspaceKey,
            workspaceKey,
          };
          const installed = yield* place(orgId, adminId, owner, install, {
            name: grant.team?.name ?? grant.enterprise?.name ?? "Slack",
          });
          yield* assertSlackInstaller(db, orgId, {
            slackUserId: grant.authed_user.id,
            teamId: install.teamId,
            userId: adminId,
          }).pipe(
            Effect.catchAll((cause) =>
              Effect.logWarning("ledger slack identity failed", cause)
            )
          );
          return installed;
        }).pipe(Effect.withSpan("SlackOAuth.callback")),
    });
  })
);
