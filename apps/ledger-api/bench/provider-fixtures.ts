import { LedgerDatabase } from "@avazal/ledger/db/ledger-database";
import { bindGithub } from "@avazal/ledger/sources/github/install/github-connections";
import {
  bindLinear,
  disconnectLinear,
} from "@avazal/ledger/sources/linear/install/linear-connections";
import { chooseLinearTeams } from "@avazal/ledger/sources/linear/install/linear-teams";
import {
  SlackInstalls,
  SlackInstallsLive,
} from "@avazal/ledger/sources/slack/store/slack-installs";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { Callers } from "../src/auth/callers";
import { github, linear, slack } from "./provider-deliveries";

const SLACK_SOURCE = "src_bench_slack";

type Actor = Parameters<typeof bindLinear>[1];

const connectGithub = (actor: Parameters<typeof bindGithub>[1]) =>
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const bound = yield* bindGithub(
      db,
      actor,
      String(github.installation),
      "0",
      {
        githubOwnerId: String(github.owner),
        githubOwnerLogin: "bench",
        githubOwnerType: "Organization",
        repositoryIds: [String(github.repo)],
      }
    );
    return typeof bound === "string"
      ? yield* Effect.dieMessage(`Synthetic GitHub install: ${bound}`)
      : bound.sourceId;
  });

export const connectLinear = (actor: Actor, workspaceId = linear.id) =>
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const bound = yield* bindLinear(db, actor, {
      id: workspaceId,
      name: "Bench",
      urlKey: "bench",
      teams: [
        {
          id: linear.team,
          key: linear.key,
          name: "Benchmark",
          issueCount: 142,
        },
        { id: "team-extra", key: "EXTRA", name: "Not recorded", issueCount: 9 },
      ],
    });
    return bound === "conflict"
      ? yield* Effect.dieMessage("Synthetic Linear install conflicts")
      : bound.sourceId;
  });

const connectSlack = ({ orgId, userId }: Actor) =>
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const installs = yield* SlackInstalls;
    yield* Effect.promise(() =>
      db.execute(sql`insert into ledger.sources
        (org_id, id, kind, name, created_by, granted_at, created_at)
        values (${orgId}, ${SLACK_SOURCE}, 'slack', 'Slack · Bench', ${userId}, now(), now())`)
    );
    const installed = yield* installs.save(orgId, SLACK_SOURCE, {
      apiAppId: slack.app,
      enterpriseId: undefined,
      installedBy: userId,
      isEnterpriseInstall: false,
      teamId: slack.team,
      workspaceKey: slack.team,
    });
    if (!installed) {
      return yield* Effect.dieMessage("Synthetic Slack install was not saved");
    }
    yield* Effect.promise(() =>
      db.transaction(async (tx) => {
        await tx.execute(sql`insert into ledger.source_targets
          (org_id, source_id, target, state, chosen_by, chosen_at)
          values (${orgId}, ${SLACK_SOURCE}, ${slack.channel}, 'recording', ${userId}, now())`);
        await tx.execute(sql`insert into ledger.slack_channels
          (org_id, source_id, channel_id, team_id, name, topic, restricted)
          values (${orgId}, ${SLACK_SOURCE}, ${slack.channel}, ${slack.team}, 'bench', '', false)`);
      })
    );
    return SLACK_SOURCE;
  });

export const providerFixtures = (cookie: string) =>
  Effect.gen(function* () {
    const callers = yield* Callers;
    const { orgId, principal, sessionId } = yield* callers.resolve(
      new Headers({ cookie })
    );
    if (sessionId === undefined) {
      return yield* Effect.dieMessage(
        "The benchmark seed requires an admin session"
      );
    }
    const actor = { orgId, userId: principal, sessionId };
    const db = yield* LedgerDatabase;
    const linearId = yield* connectLinear(actor);
    const chosen = yield* chooseLinearTeams(db, actor, {
      sourceId: linearId,
      teamIds: [linear.team],
    });
    if (!chosen) {
      return yield* Effect.dieMessage("Synthetic Linear team was not selected");
    }
    const disconnectedLinearId = yield* connectLinear(
      actor,
      "99d7bb18-198a-4e90-8427-c72e0778c8df"
    );
    if (!(yield* disconnectLinear(db, orgId, disconnectedLinearId))) {
      return yield* Effect.dieMessage(
        "Synthetic Linear install was not disconnected"
      );
    }
    return {
      actor,
      disconnectedLinearId,
      linearId,
      githubId: yield* connectGithub(actor),
      slackId: yield* Effect.provide(connectSlack(actor), SlackInstallsLive),
    };
  });

export type ProviderFixtures = Effect.Effect.Success<
  ReturnType<typeof providerFixtures>
>;
