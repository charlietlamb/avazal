import type { EventView } from "@/ledger/api/contract/event";
import type {
  ServerInput,
  ServerOutput,
} from "@/ledger/api/contract/server-operations";

export type LogFilters = Pick<
  ServerInput<"events.search">,
  "actor" | "from" | "person" | "query" | "sourceKind"
>;

export type WireEvent = ServerOutput<"events.get">;

export interface LogPage {
  readonly asOfSeq?: number;
  readonly items: readonly EventView[];
  readonly nextCursor: string | null;
}

export interface LogTail {
  readonly items: readonly EventView[];
  readonly nextSeq: number;
}
