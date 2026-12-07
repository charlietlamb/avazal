import { DatabaseConfigLive } from "@avazal/db-client/database-config";
import { sql } from "drizzle-orm";
import { Config, Effect, Layer, Record, Schema } from "effect";
import { askIdOf } from "../../../src/asks/ask-id";
import { LedgerDatabaseLive } from "../../../src/db/ledger-database";
import { rows } from "../../support/test-store";
import { actorOf } from "../harness/actors";
import { installLinear } from "../harness/linear-install";
import { run } from "../harness/play";
import { orgOf } from "../harness/synthetic-org";
import { startOf } from "../harness/timeline";
import { channels } from "../org/cast";
import { board } from "../stories/board";
import { expectedFor } from "./expected";
import { resetOrg } from "./reset-org";
import { castInSlack } from "./slack-fake";
import { stackApi } from "./stack-api";
import { stackTransport } from "./stack-transport";

const GITHUB_SECRET = "whsec_c3ludGhldGljLWF2YXphbC1naXRodWItc2VjcmV0";
const LINEAR_ORGANIZATION = "lin-org-avazal";

const env = Config.all({
  cookie: Config.string("SCENARIO_COOKIE"),
  ledgerUrl: Config.string("LEDGER_API_URL"),
  linearSecret: Config.string("LEDGER_LINEAR_WEBHOOK_SECRET"),
  serverUrl: Config.string("AUTH_SERVER_URL"),
  slackControl: Config.string("E2E_SLACK_CONTROL_URL"),
  slackSecret: Config.string("LEDGER_SLACK_SIGNING_SECRET"),
  webUrl: Config.string("E2E_WEB_URL"),
});

const Created = Schema.Struct({ id: Schema.String });

const slackInstall = Effect.flatMap(
  rows<{
    org_id: string;
    source_id: string;
    team_id: string;
    api_app_id: string;
    slack_user_id: string;
    user_id: string;
  }>(
    sql`select i.org_id, i.source_id, i.team_id, i.api_app_id, k.slack_user_id, k.user_id from ledger.slack_installs i
      join ledger.slack_connections k on k.org_id = i.org_id and k.source_id = i.source_id and k.token is not null
      where i.disabled_at is null order by i.installed_at desc, k.connected_at desc limit 1`
  ),
  ([row]) =>
    row === undefined
      ? Effect.dieMessage("connect Slack to the Ledger before seeding")
      : Effect.succeed({
          orgId: row.org_id,
          sourceId: row.source_id,
          teamId: row.team_id,
          appId: row.api_app_id,
          slackUserId: row.slack_user_id,
          userId: row.user_id,
          enterpriseId: undefined,
        })
);

const seed = Effect.gen(function* () {
  const config = yield* env;
  const api = stackApi(config.webUrl, config.cookie);
  const workspace = yield* slackInstall;
  yield* castInSlack(config.slackControl, workspace.slackUserId);
  yield* resetOrg(workspace.orgId);
  yield* api.call("targets.set", {
    sourceId: workspace.sourceId,
    ids: Object.values(channels).map(({ id }) => id),
  });
  const github = yield* api.read(
    "sources.create",
    { name: "avazal/core", kind: "github", secret: GITHUB_SECRET },
    Created
  );
  yield* installLinear(workspace.orgId, LINEAR_ORGANIZATION);
  const transport = yield* stackTransport(
    workspace.orgId,
    {
      github: { source: github.id, secret: GITHUB_SECRET },
      ledgerUrl: config.ledgerUrl,
      linearSecret: config.linearSecret,
      serverUrl: config.serverUrl,
      slack: { secret: config.slackSecret, workspace },
    },
    api
  );
  yield* transport.confirm(["charlie"]);
  const org = orgOf({
    id: workspace.orgId,
    linearOrganization: LINEAR_ORGANIZATION,
    teamId: workspace.teamId,
    start: yield* startOf,
    transport,
  });
  const roots = yield* run(board, org);
  const askOf = (root: string) =>
    askIdOf(
      org.id,
      root,
      actorOf(org, "charlie", root.startsWith("github:") ? "github" : "slack")
    );
  const seeded = {
    asks: Record.map(roots, askOf),
    expected: expectedFor(board, roots, askOf),
  };
  yield* Effect.sync(() => process.stdout.write(JSON.stringify(seeded)));
});

await Effect.runPromise(
  seed.pipe(
    Effect.provide(LedgerDatabaseLive.pipe(Layer.provide(DatabaseConfigLive))),
    Effect.scoped
  )
);
