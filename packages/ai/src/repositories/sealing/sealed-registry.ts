import type { AnySealedTable } from "@avazal/crypto/sealing/sealed-table";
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
