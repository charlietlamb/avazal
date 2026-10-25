import type { AnySealedTable } from "@avazal/crypto/sealed-table";
import {
  AiSettingsTable,
  SenderOverrides,
  SmartLabelOverrides,
  SmartLabels,
} from "./sealed-tables";

export const AiSealedTables: readonly AnySealedTable[] = [
  AiSettingsTable,
  SmartLabels,
  SenderOverrides,
  SmartLabelOverrides,
];
