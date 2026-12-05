import { dataKeyTable } from "@avazal/crypto/keys/data-keys/data-key-table";
import { ledger } from "../ledger-schema";

export const dataKeys = dataKeyTable(ledger.table);
