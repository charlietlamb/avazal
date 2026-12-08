import { slackApiUrl } from "@avazal/config";
import { HttpApiSchema } from "@effect/platform";
import {
  Config,
  Context,
  Effect,
  Layer,
  Option,
  Redacted,
  Schema,
} from "effect";
import { LedgerDatabase } from "../../../db/ledger-database";
import type { SourceQuotaReached } from "../../../intake/intake-errors";
import { IntakeStore } from "../../../intake/store/intake-store";
import type { StoreUnavailable } from "../../../schema/errors";
import type { SourceId } from "../../../schema/ids";
import { personOf } from "../../../schema/person-of";
import { SlackApi, SlackApiError, type SlackFailure } from "../api/slack-api";
import { oauthAccess, type SlackGrant } from "../api/slack-methods";
import { MembershipSync } from "../lifecycle/membership-sync";
import { SlackApp } from "../slack-app";
import { BOT_SCOPES, USER_SCOPES } from "../slack-scopes";
import type { InstallFields, InstallRow } from "../store/install-repository";
import { SlackConnections } from "../store/slack-connections";
import { SlackInstalls } from "../store/slack-installs";
import { SlackActors } from "../targets/choice";
import { assertSlackInstaller } from "./slack-identity";

const AUTHORIZE_PATH = "/oauth/v2/authorize";

const recordOrganizationBotGrants = Config.boolean(
  "LEDGER_ORGANIZATION_BOT_GRANTS"
).pipe(
  Config.withDefault(false),
  Effect.orElseSucceed(() => false)
);

export class StateRejected extends Schema.TaggedError<StateRejected>()(
  "StateRejected",
  { hint: Schema.String },
  HttpApiSchema.annotations({ status: 400 })
) {}

export class WorkspaceClaimed extends Schema.TaggedError<WorkspaceClaimed>()(
  "WorkspaceClaimed",
  {
    hint: Schema.String,
    team: Schema.String,
    workspaceKey: Schema.String,
    orgId: Schema.String,
    claimedBy: Schema.String,
  },
  HttpApiSchema.annotations({ status: 409 })
) {}

export interface Installed {
  readonly organization: boolean;
  readonly orgId: string;
  readonly sourceId: SourceId;
}

export interface Connecting {
  readonly bot: boolean;
  readonly teamId: string | undefined;
}

export class SlackOAuth extends Context.Tag("@avazal/ledger/SlackOAuth")<
  SlackOAuth,
  {
    readonly start: (
      orgId: string,
      userId: string,
      connecting: Connecting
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

const missing = (code: string) =>
  new SlackApiError({ method: "oauth.v2.access", code });

const workspaceOf = (grant: SlackGrant) =>
  Effect.fromNullable(
    (grant.is_enterprise_install ? grant.enterprise?.id : undefined) ??
      grant.team?.id ??
      grant.enterprise?.id
  ).pipe(
    Effect.map((workspaceKey) => ({
      workspaceKey,
      team: grant.team?.name ?? grant.enterprise?.name ?? "Slack",
    })),
    Effect.mapError(() => missing("missing_workspace"))
  );

const grantedTo = (grant: SlackGrant, bot: boolean) => {
  const { slackUserId, token, scope } = bot
    ? {
        slackUserId: grant.bot_user_id,
        token: grant.access_token,
        scope: grant.scope,
      }
    : {
        slackUserId: grant.authed_user.id,
        token: grant.authed_user.access_token,
        scope: grant.authed_user.scope,
      };
  return slackUserId === undefined || token === undefined
    ? Effect.fail(missing("missing_token"))
    : Effect.succeed({
        slackUserId,
        token: Redacted.make(token),
        scopes: (scope ?? "").split(",").filter(Boolean),
      });
};

export const SlackOAuthLive = Layer.effect(
  SlackOAuth,
  Effect.gen(function* () {
    const app = yield* SlackApp;
    const actors = yield* SlackActors;
    const api = yield* SlackApi;
    const installs = yield* SlackInstalls;
    const connections = yield* SlackConnections;
    const membership = yield* MembershipSync;
    const store = yield* IntakeStore;
    const db = yield* LedgerDatabase;
    const authorizeUrl = new URL(AUTHORIZE_PATH, yield* slackApiUrl).href;

    const canRecordBotGrant = (orgId: string, userId: string, bot: boolean) =>
      Effect.gen(function* () {
        if (!(bot && (yield* recordOrganizationBotGrants))) {
          return false;
        }
        const actor = yield* actors.fromUser(orgId, userId);
        if (Option.isNone(actor) || actor.value.role !== "admin") {
          return yield* new StateRejected({
            hint: "An organization admin must connect the Slack bot",
          });
        }
        return true;
      });

    const place = (
      orgId: string,
      userId: string,
      owner: Option.Option<InstallRow>,
      install: InstallFields,
      { name }: { readonly name: string }
    ) =>
      Effect.gen(function* () {
        const fresh = Effect.tap(
          store.createSource(orgId, {
            kind: "slack",
            name,
            createdBy: userId,
            secrets: [],
          }),
          (sourceId) => installs.save(orgId, sourceId, install)
        ).pipe(Effect.catchTag("GithubAppActive", Effect.die));
        if (Option.isNone(owner)) {
          return { orgId, sourceId: yield* fresh };
        }
        const reattached = yield* installs.save(
          orgId,
          owner.value.source_id,
          install
        );
        return reattached
          ? { orgId, sourceId: owner.value.source_id }
          : { orgId, sourceId: yield* fresh };
      });

    return SlackOAuth.of({
      start: (orgId, userId, { bot, teamId }) =>
        installs.issueState(orgId, { adminId: userId, bot }).pipe(
          Effect.map((state) => {
            const url = new URL(authorizeUrl);
            url.searchParams.set("client_id", app.clientId);
            url.searchParams.set(
              bot ? "scope" : "user_scope",
              (bot ? BOT_SCOPES : USER_SCOPES).join(",")
            );
            url.searchParams.set("redirect_uri", app.redirectUri);
            url.searchParams.set("state", state);
            if (teamId !== undefined) {
              url.searchParams.set("team", teamId);
            }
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
              hint: "Connect Slack again from Sources",
            });
          }
          const { orgId, bot } = claimed.value;
          const grant = yield* oauthAccess({
            clientId: app.clientId,
            clientSecret: app.clientSecret,
            code,
            redirectUri: app.redirectUri,
          }).pipe(Effect.provideService(SlackApi, api));
          const { workspaceKey, team } = yield* workspaceOf(grant);
          const owner = yield* installs.owner(workspaceKey);
          if (Option.isSome(owner) && owner.value.org_id !== orgId) {
            return yield* new WorkspaceClaimed({
              hint: "Another ledger org already records this Slack workspace",
              team,
              workspaceKey,
              orgId,
              claimedBy: owner.value.org_id,
            });
          }
          const { slackUserId, token, scopes } = yield* grantedTo(grant, bot);
          const install = {
            apiAppId: grant.app_id,
            enterpriseId: grant.enterprise?.id,
            installedBy: userId,
            isEnterpriseInstall: grant.is_enterprise_install,
            teamId: grant.team?.id ?? workspaceKey,
            workspaceKey,
          };
          const recordBotGrant = yield* canRecordBotGrant(orgId, userId, bot);
          const installed = yield* place(orgId, userId, owner, install, {
            name: team,
          });
          yield* connections.connect(
            orgId,
            installed.sourceId,
            {
              bot,
              recordBotGrant,
              slackUserId,
              userId,
              personId: personOf(userId),
              scopes,
            },
            token
          );
          if (!bot) {
            yield* membership.sync({
              orgId,
              sourceId: installed.sourceId,
              slackUserId,
            });
          }
          yield* assertSlackInstaller(db, orgId, {
            slackUserId: grant.authed_user.id,
            teamId: install.teamId,
            userId,
          }).pipe(
            Effect.catchAll((cause) =>
              Effect.logWarning("ledger slack identity failed", cause)
            )
          );
          return { ...installed, organization: bot };
        }).pipe(Effect.withSpan("SlackOAuth.callback")),
    });
  })
);
