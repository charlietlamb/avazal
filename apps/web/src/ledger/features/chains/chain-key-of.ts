import type { LedgerEvent } from "@/ledger/api/contract/event";

const CHAIN_PREFIX = "linear:";

const keyOf = (subject: string) =>
  subject.startsWith(CHAIN_PREFIX)
    ? subject.slice(CHAIN_PREFIX.length)
    : undefined;

export const chainKeyOf = (event: LedgerEvent) =>
  keyOf(event.subject) ??
  event.refs.map((ref) => keyOf(ref.to)).find((key) => key !== undefined);
