import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import type { Database } from "@avazal/db/client";

export type Db = typeof Database.Service;

export type Sealed = typeof SealedTables.Service;

export const sealedRows = SealedTables;

export interface Owner {
  readonly addresses: readonly string[];
  readonly organizationId: string;
  readonly userId: string;
}
