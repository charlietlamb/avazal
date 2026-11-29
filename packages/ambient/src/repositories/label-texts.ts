import { orgScope } from "@avazal/crypto/scopes/scope";
import { sealedTable } from "@avazal/crypto/sealing/sealed-table";
import { ambientLabel } from "@avazal/db/schema";
import { Schema } from "effect";

export const LabelTexts = sealedTable(ambientLabel, {
  cells: { text: Schema.String },
  lookups: { textHmac: { from: "text", value: ({ text }) => text } },
  rowId: ["messageSource", "conversationId", "messageId"],
  scope: ["organizationId", orgScope],
});
