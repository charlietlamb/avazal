import type { PgClient } from "@effect/sql-pg";
import { Effect } from "effect";
import type { LedgerEvent } from "../event";
import { visible } from "./visible";

export const deployType = "github.deployment.succeeded";

export const deployMatchStatement = (
  sql: PgClient.PgClient,
  org: string,
  deployId: string
) => {
  const target = (
    origin: string,
    relation: string,
    type: string,
    basis?: "verified"
  ) => {
    const alias = sql(origin);
    return sql`
      SELECT e.* FROM ledger.refs r
      CROSS JOIN LATERAL (
        SELECT e.* FROM ledger.events e
        WHERE ${visible(sql, org)} AND e.type = ${type} AND e.id = r.target
        UNION ALL
        SELECT e.* FROM ledger.events e
        WHERE ${visible(sql, org)} AND e.type = ${type} AND e.subject = r.target COLLATE "default"
      ) e
      WHERE r.org_id = ${org} AND r.event_id = ${alias}.id AND r.rel = ${relation}
        AND ${basis ? sql`r.basis = ${basis}` : sql`r.basis IN ('asserted', 'verified')`}
    `;
  };
  return sql<{
    readonly sessionId: string;
    readonly ticketId: string;
    readonly tokenCostUsd: number | null;
  }>`
    WITH deploy AS MATERIALIZED (
      SELECT e.id FROM ledger.events e
      WHERE ${visible(sql, org)} AND e.id = ${deployId} AND e.type = ${deployType}
    ), merged AS MATERIALIZED (
      SELECT DISTINCT e.subject
      FROM deploy
      CROSS JOIN LATERAL (${target("deploy", "contains", "github.commit.pushed", "verified")}) commit
      JOIN ledger.refs r ON r.org_id = ${org} AND r.target IN (commit.id, commit.subject)
        AND r.rel = 'contains' AND r.basis = 'verified'
      JOIN ledger.events e ON e.id = r.event_id
      WHERE ${visible(sql, org)} AND e.type = 'github.pull_request.merged'
    ), pr AS MATERIALIZED (
      SELECT e.id FROM merged
      JOIN ledger.events e ON e.org_id = ${org} AND e.subject = merged.subject
      WHERE ${visible(sql, org)} AND e.type = 'github.pull_request.opened'
    )
    SELECT DISTINCT session.id AS "sessionId", ticket.id AS "ticketId",
      session.body -> 'data' -> 'tokenCostUsd' AS "tokenCostUsd"
    FROM pr
    CROSS JOIN LATERAL (${target("pr", "from", "agent.session.completed")}) session
    CROSS JOIN LATERAL (${target("pr", "fixes", "linear.issue.created", "verified")}) ticket
    JOIN LATERAL (${target("session", "for", "linear.issue.created")}) session_ticket
      ON session_ticket.id = ticket.id
    WHERE ticket.body -> 'data' ->> 'priority' = 'P0'
  `;
};

export const matchDeploy = (
  sql: PgClient.PgClient,
  org: string,
  event: Pick<LedgerEvent, "id" | "type">
) =>
  event.type === deployType
    ? deployMatchStatement(sql, org, event.id)
    : Effect.succeed([]);
