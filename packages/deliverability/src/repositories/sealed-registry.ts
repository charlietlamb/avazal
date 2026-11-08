import type { AnySealedTable } from "@avazal/crypto/sealing/sealed-table";
import { Failures } from "./delivery-failures";
import { Suppressions } from "./recipient-suppressions";

export const DeliverabilitySealedTables: readonly AnySealedTable[] = [
  Failures,
  Suppressions,
];
