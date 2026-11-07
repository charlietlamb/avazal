import type {
  CellSchemas,
  Columns,
  Row,
  SealedTable,
} from "@avazal/crypto/sealing/sealed-table";
import type { SealedTablesShape } from "@avazal/crypto/sealing/sealed-tables";
import type { Table } from "drizzle-orm";
import { Array as Arr, Effect } from "effect";

export const sealOne = <
  T extends Table,
  C extends CellSchemas,
  L extends Columns<T>,
  W extends Row,
>(
  sealed: SealedTablesShape,
  table: SealedTable<T, C, L>,
  row: W
) => sealed.seal(table, [row]).pipe(Effect.flatMap(Arr.head), Effect.orDie);
