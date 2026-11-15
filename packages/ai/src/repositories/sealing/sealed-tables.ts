import { orgScope } from "@avazal/crypto/scopes/scope";
import { sealedTable } from "@avazal/crypto/sealing/sealed-table";
import { memberSettings } from "@avazal/db/schema";
import { Schema } from "effect";

export const AiMemberSettings = sealedTable(memberSettings, {
  scope: ["organizationId", orgScope],
  rowId: ["organizationId", "userId"],
  cells: { aiInstructions: Schema.NullOr(Schema.String) },
});
