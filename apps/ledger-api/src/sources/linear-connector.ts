import type { SourceConnectorsShape } from "@avazal/ledger/api/sources/source-connectors";
import { notFound } from "@avazal/ledger/api/sources/source-guards";
import { LedgerDatabase } from "@avazal/ledger/db/ledger-database";
import {
  disconnectLinear,
  linearConnections,
} from "@avazal/ledger/sources/linear/install/linear-connections";
import {
  chooseLinearTeams,
  linearTeams,
} from "@avazal/ledger/sources/linear/install/linear-teams";
import { Effect, Option } from "effect";
import {
  LEDGER_LINEAR_CONNECT_PATH,
  ledgerLinearConfig,
} from "../auth/linear-provider";

export const makeLinearConnector = Effect.gen(function* () {
  const db = yield* LedgerDatabase;
  const config = yield* ledgerLinearConfig;
  const connector: SourceConnectorsShape["linear"] = {
    available: Option.isSome(config),
    connect: () =>
      Effect.map(
        Effect.orDie(config),
        ({ siteOrigin }) => new URL(LEDGER_LINEAR_CONNECT_PATH, siteOrigin).href
      ),
    details: (orgId) =>
      Effect.map(
        linearConnections(db, orgId),
        (rows) =>
          new Map(
            rows.map((row) => [
              row.source_id,
              {
                status: row.status,
                detail: {
                  organizationId: row.organization_id,
                  urlKey: row.url_key,
                },
              },
            ])
          )
      ),
    disconnect: (orgId, sourceId) => disconnectLinear(db, orgId, sourceId),
    targets: {
      adminOnly: true,
      list: (orgId, sourceId) =>
        Effect.flatMap(linearTeams(db, orgId, sourceId), (teams) =>
          Option.match(teams, {
            onNone: () => Effect.succeed({ items: [], nextCursor: null }),
            onSome: (items) =>
              Effect.succeed({
                items: items.map((team) => ({
                  id: team.team_id,
                  name: team.name,
                  key: team.key,
                  issues: team.issue_count,
                  recorded: team.recording,
                })),
                nextCursor: null,
              }),
          })
        ),
      set: (caller, sourceId, teamIds) =>
        Effect.flatMap(
          chooseLinearTeams(
            db,
            { orgId: caller.orgId, userId: caller.principal },
            { sourceId, teamIds }
          ),
          (chosen) => (chosen ? Effect.void : Effect.fail(notFound))
        ),
    },
  };
  return connector;
});
