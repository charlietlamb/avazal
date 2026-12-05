import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { bigserial, index, jsonb, primaryKey, text } from "drizzle-orm/pg-core";
import { orgId } from "../columns";
import { ledger } from "../ledger-schema";
import { ofSource } from "./sources";

export const githubInstalls = ledger.table(
  "github_installs",
  {
    installationId: text("installation_id").primaryKey(),
    orgId: orgId(),
    sourceId: text("source_id").notNull(),
    accountId: text("account_id").notNull(),
    account: text("account").notNull(),
    accountType: text("account_type").notNull(),
    state: text("state").notNull(),
    scope: jsonb("scope"),
  },
  (t) => [
    index("github_installs_org_idx").on(t.orgId),
    ofSource("github_installs_source_fk", t.orgId, t.sourceId),
    oneOf("github_install_state_check", t.state, [
      "active",
      "disconnected",
      "paused",
      "revoked",
    ]),
  ]
);

export const githubInstallNotices = ledger.table(
  "github_install_notices",
  {
    installationId: text("installation_id").notNull(),
    digest: text("digest").notNull(),
    revision: bigserial("revision", { mode: "bigint" }).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.installationId, t.digest] }),
    index("github_notices_revision_idx").on(t.installationId, t.revision),
  ]
);

export const githubInstallIntents = ledger.table(
  "github_install_intents",
  {
    stateHash: text("state_hash").primaryKey(),
    orgId: orgId(),
    userId: text("user_id").notNull(),
    sessionId: text("session_id").notNull(),
    expiresAt: instant("expires_at").notNull(),
    installationId: text("installation_id"),
    verifier: text("verifier"),
  },
  (t) => [index("github_intents_expiry_idx").on(t.expiresAt)]
);
