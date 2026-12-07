import type { PendingOperations } from "@/ledger/api/contract/pending-operations";
import type { DashboardOperations } from "@/ledger/api/contract/server-operations";
import type { Contract } from "@/ledger/api/contract/transport";
import { LedgerError } from "@/ledger/api/ledger-error";
import type { MockStore } from "@/ledger/api/mock/store";

export type HandlersOf<Operations extends Contract<Operations>> = {
  readonly [Name in keyof Operations]: (
    store: MockStore,
    input: Operations[Name]["input"]
  ) => Operations[Name]["output"];
};

export type Handlers = HandlersOf<PendingOperations>;

export const found = <T>(
  operation: keyof PendingOperations | keyof DashboardOperations,
  value: T | undefined,
  id: string
): T => {
  if (value === undefined) {
    throw new LedgerError(operation, 404, {
      _tag: "NotFound",
      message: `No match for ${id}`,
    });
  }
  return value;
};

let counter = 0;

export const nextId = (prefix: string) => {
  counter += 1;
  return `${prefix}_${Date.now().toString(36)}${counter}`;
};
