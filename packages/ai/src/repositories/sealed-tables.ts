import { mailScope, orgScope } from "@avazal/crypto/scope";
import { sealedTable } from "@avazal/crypto/sealed-table";
import {
  aiSettings,
  senderOverride,
  smartLabel,
  smartLabelOverride,
} from "@avazal/db/schema";
import { Schema } from "effect";

export const AiSettingsTable = sealedTable(aiSettings, {
  scope: ["organizationId", orgScope],
  rowId: ["userId"],
  cells: { instructions: Schema.NullOr(Schema.String) },
});

export const SmartLabels = sealedTable(smartLabel, {
  scope: ["organizationId", orgScope],
  rowId: ["id"],
  cells: { name: Schema.String, description: Schema.String },
});

const senderCells = { senderEmail: Schema.String };

const senderLookups = {
  senderLookup: {
    from: "senderEmail",
    value: (cells: { readonly senderEmail: string }) => cells.senderEmail,
  },
} as const;

export const SenderOverrides = sealedTable(senderOverride, {
  scope: ["accountId", mailScope],
  rowId: ["accountId", "senderLookup"],
  cells: senderCells,
  lookups: senderLookups,
});

export const SmartLabelOverrides = sealedTable(smartLabelOverride, {
  scope: ["accountId", mailScope],
  rowId: ["labelId", "accountId", "senderLookup"],
  cells: senderCells,
  lookups: senderLookups,
});
