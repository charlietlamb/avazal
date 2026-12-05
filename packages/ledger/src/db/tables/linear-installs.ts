import { oneOf } from "@avazal/accounts/tables/columns";
import { index, text } from "drizzle-orm/pg-core";
import { orgId } from "../columns";
import { ledger } from "../ledger-schema";
import { ofSource } from "./sources";

export const linearInstalls = ledger.table(
  "linear_installs",
  {
    organizationId: text("organization_id").primaryKey(),
    orgId: orgId(),
    sourceId: text("source_id").notNull(),
    name: text("name").notNull(),
    urlKey: text("url_key").notNull(),
    state: text("state").notNull(),
  },
  (t) => [
    index("linear_installs_org_idx").on(t.orgId),
    ofSource("linear_installs_source_fk", t.orgId, t.sourceId),
    oneOf("linear_install_state_check", t.state, [
      "active",
      "disconnected",
      "revoked",
    ]),
  ]
);
