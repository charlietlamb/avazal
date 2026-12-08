import { expect } from "bun:test";
import { randomBytes } from "node:crypto";
import { signSlackAgentToken } from "@avazal/ledger/api/slack-agent-token";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { Admin } from "./support/auth-tables";
import {
  AGENT_TOKEN,
  client,
  Harness,
  workspaceSession,
} from "./support/harness";
import { mcp } from "./support/ledger-calls";

const SOURCE = "src_slack_agent";
const ASKER = "UASKER";

const install = (orgId: string, userId: string, teamId: string) =>
  Effect.flatMap(Admin, (admin) =>
    Effect.promise(async () => {
      for (const statement of [
        sql`insert into ledger.sources (org_id, id, name, kind, created_by, granted_at, created_at)
          values (${orgId}, ${SOURCE}, 'Acme', 'slack', ${userId}, now(), now())`,
        sql`insert into ledger.slack_installs (org_id, source_id, workspace_key, api_app_id, team_id, is_enterprise_install, installed_by, installed_at)
          values (${orgId}, ${SOURCE}, ${`team:${teamId}`}, 'A1', ${teamId}, false, ${userId}, now())`,
        sql`insert into ledger.slack_connections (org_id, source_id, slack_user_id, user_id, person_id, token, scopes, bot, connected_at)
          values (${orgId}, ${SOURCE}, ${ASKER}, ${userId}, 'per_asker', decode('01', 'hex'), '{}', false, now())`,
      ]) {
        await admin.execute(statement);
      }
      return () =>
        admin.execute(
          sql`update ledger.slack_installs set disabled_at = now() where org_id = ${orgId}`
        );
    })
  );

it.live(Harness, 120_000)("ledger mcp answers the Slack agent", (it) => {
  it.effect("as the Slack user who connected, and nobody else", () =>
    Effect.gen(function* () {
      const send = yield* client;
      const session = yield* workspaceSession("slack-asker@ledger.test");
      const teamId = `T${randomBytes(4).toString("hex").toUpperCase()}`;
      const disable = yield* install(session.orgId, session.userId, teamId);
      const now = Date.now();
      const status = (token: string) =>
        Effect.map(
          mcp(send, token, "tools/call", {
            name: "inbox_list",
            arguments: { group: "needsYou" },
          }),
          ({ status, body }) => [status, body.result?.isError ?? null]
        );
      const asker = { teamId, userId: ASKER };

      expect(
        yield* status(signSlackAgentToken(AGENT_TOKEN, asker, now))
      ).toEqual([200, false]);
      for (const refused of [
        signSlackAgentToken(AGENT_TOKEN, { teamId, userId: "USTRANGER" }, now),
        signSlackAgentToken("not-the-secret", asker, now),
        signSlackAgentToken(AGENT_TOKEN, asker, now - 3_600_000),
      ]) {
        expect(yield* status(refused)).toEqual([401, null]);
      }

      yield* Effect.promise(disable);
      expect(
        yield* status(signSlackAgentToken(AGENT_TOKEN, asker, now))
      ).toEqual([401, null]);
    })
  );
});
