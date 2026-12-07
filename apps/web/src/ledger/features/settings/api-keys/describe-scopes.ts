import type { LedgerScope } from "@avazal/ledger/schema/oauth-scopes";

const WRITE_SCOPES: ReadonlySet<LedgerScope> = new Set([
  "ledger:write",
  "links:decide",
  "triggers:write",
  "people:link",
]);

export const describeScopes = (scopes: readonly LedgerScope[]): string => {
  const reads = scopes.includes("ledger:read");
  const writes = scopes.some((scope) => WRITE_SCOPES.has(scope));
  if (reads && writes) {
    return "Read and write";
  }
  if (writes) {
    return "Write only";
  }
  return reads ? "Read only" : "No access";
};
