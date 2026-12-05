import type {
  InputOf,
  OperationName,
  OutputOf,
} from "@/ledger/api/contract/operations";
import { LedgerError } from "@/ledger/api/ledger-error";
import type { MockStore } from "@/ledger/api/mock/store";

export type Handlers = {
  readonly [Name in OperationName]: (
    store: MockStore,
    input: InputOf<Name>
  ) => OutputOf<Name>;
};

export const found = <T>(
  operation: OperationName,
  value: T | undefined,
  id: string
): T => {
  if (value === undefined) {
    throw new LedgerError(operation, `No match for ${id}`, "Check the id.");
  }
  return value;
};

let counter = 0;

export const nextId = (prefix: string) => {
  counter += 1;
  return `${prefix}_${Date.now().toString(36)}${counter}`;
};
