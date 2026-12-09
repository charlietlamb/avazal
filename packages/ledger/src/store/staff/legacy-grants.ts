import { sql } from "drizzle-orm";

export const revokeLegacyLedgerGrants = (role: string) => sql`
  revoke select (org_id, id, kind, enabled, private_to) on ledger.sources from ${sql.identifier(role)};
  revoke select (org_id, source_id, disabled_at) on ledger.slack_installs from ${sql.identifier(role)};
  revoke select (org_id, source_id, state) on ledger.github_installs from ${sql.identifier(role)};
  revoke select (org_id, source_id, target, state) on ledger.source_targets from ${sql.identifier(role)};
  revoke select (org_id, key_scope) on ledger.restricted_scopes from ${sql.identifier(role)};
  revoke select (org_id, source_id, channel_id, restricted, pause_reason) on ledger.slack_channels from ${sql.identifier(role)};
  revoke select (id, org_id, source_id, key_scope, type, occurred_at, received_at, logical_id) on ledger.events from ${sql.identifier(role)};
  revoke select (org_id, logical_id, event_id, until_seq) on ledger.current_versions from ${sql.identifier(role)};
  revoke select (org_id, source_id, scope, key, erased_at) on ledger.erasures from ${sql.identifier(role)};
`;
