import type { LedgerDatabase } from "@avazal/ledger/db/ledger-database";
import { githubScopeOf } from "@avazal/ledger/schema/github-scope";
import { githubConnections } from "@avazal/ledger/sources/github/install/github-connections";
import type { Context } from "effect";
import { Effect } from "effect";

const MANAGE_PATHS = {
  User: () => "/settings/installations",
  Organization: (account: string) =>
    `/organizations/${encodeURIComponent(account)}/settings/installations`,
  Enterprise: (account: string) =>
    `/enterprises/${encodeURIComponent(account)}/settings/installations`,
};

export const githubDetails = (
  db: Context.Tag.Service<typeof LedgerDatabase>,
  orgId: string
) =>
  Effect.map(
    githubConnections(db, orgId),
    (rows) =>
      new Map(
        rows.map((row) => [
          row.source_id,
          {
            status: row.status,
            detail: {
              via: "app" as const,
              installationId: row.installation_id,
              account: row.account,
              manageUrl: `https://github.com${MANAGE_PATHS[row.account_type](row.account)}/${row.installation_id}`,
              repositories: row.repositories,
              scope: githubScopeOf(row.scope),
            },
          },
        ])
      )
  );
