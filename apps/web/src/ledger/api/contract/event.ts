import type { ChainState } from "@/ledger/api/contract/chain";
import type { PersonRef } from "@/ledger/api/contract/person";

export type EventId = `evt_${string}`;

type TimeSource = "provided" | "received";

export interface EventRef {
  readonly label?: string;
  readonly rel: string;
  readonly to: string;
}

export type EventData = Readonly<Record<string, string | number | boolean>>;

export interface LedgerEvent {
  readonly actor?: string;
  readonly data?: EventData;
  readonly id: EventId;
  readonly occurredAt: string;
  readonly organizationId: string;
  readonly receivedAt: string;
  readonly refs: readonly EventRef[];
  readonly seq: number;
  readonly sourceId: string;
  readonly subject: string;
  readonly text?: string;
  readonly timeSource: TimeSource;
  readonly title: string;
  readonly type: string;
  readonly url?: string;
}

export interface EventChain {
  readonly id: string;
  readonly key: string;
  readonly state: ChainState;
  readonly title: string;
}

export interface SuggestedRef {
  readonly confidence?: number;
  readonly from: string;
  readonly label?: string;
  readonly rel: string;
  readonly to: string;
}

export interface SharedMessage {
  readonly author?: string;
  readonly link?: string;
  readonly text: string;
}

export interface EventView extends LedgerEvent {
  readonly chain?: EventChain;
  readonly person?: PersonRef;
  readonly shared?: readonly SharedMessage[];
  readonly suggestions?: readonly SuggestedRef[];
}
