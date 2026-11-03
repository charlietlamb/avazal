import type { AnySealedTable } from "@avazal/crypto/sealed-table";
import {
  AiMemberSettings,
  SenderOverrides,
  SmartLabelOverrides,
  SmartLabels,
} from "./sealed-tables";

export const AiSealedTables: readonly AnySealedTable[] = [
  AiMemberSettings,
  SmartLabels,
  SenderOverrides,
  SmartLabelOverrides,
];
