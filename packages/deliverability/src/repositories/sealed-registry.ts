import type { AnySealedTable } from "@avazal/crypto/sealed-table";
import { Failures } from "./delivery-failures";
import { Suppressions } from "./recipient-suppressions";

export const DeliverabilitySealedTables: readonly AnySealedTable[] = [
  Failures,
  Suppressions,
];
