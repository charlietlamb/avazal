import { Schema } from "effect";

export const LedgerScope = Schema.Literal(
  "ledger:read",
  "ledger:write",
  "links:decide",
  "triggers:write",
  "people:link",
  "offline_access"
);
export type LedgerScope = typeof LedgerScope.Type;

export const LEDGER_SCOPES: string[] = [...LedgerScope.literals];

export const LEDGER_SCOPE_LABELS: Readonly<Record<LedgerScope, string>> = {
  "ledger:read": "Read events and chains",
  "ledger:write": "Record events",
  "links:decide": "Confirm and reject links",
  "triggers:write": "Manage triggers",
  "people:link": "Link people across tools",
  offline_access: "Stay connected when you're away",
};
