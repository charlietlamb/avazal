import type { LinearState } from "@avazal/ledger/schema/work";
import type { EventView } from "@/ledger/api/contract/event";
import type { ActorPerson } from "@/ledger/api/contract/person";
import type { SourceKind } from "@/ledger/api/contract/source";

export type ChainState =
  | "todo"
  | "in_progress"
  | "in_review"
  | "deploy_failed"
  | "shipped"
  | "closed"
  | "canceled";

export type RefBasis = "asserted" | "derived" | "verified";

export interface ChainRef {
  readonly basis: RefBasis;
  readonly from: string;
  readonly rel: string;
  readonly to: string;
}

export interface ConfirmedLink {
  readonly confidence?: number;
  readonly from: string;
  readonly rel: string;
  readonly to: string;
}

export interface ChainStatus {
  readonly at: string;
  readonly detail?: string;
  readonly title: string;
  readonly type: string;
}

export interface ChainSummary {
  readonly anchor?: string;
  readonly id: string;
  readonly key: string;
  readonly lastEventAt: string;
  readonly linearState?: LinearState;
  readonly people: readonly ActorPerson[];
  readonly sources: readonly SourceKind[];
  readonly state: ChainState;
  readonly status?: ChainStatus;
  readonly title: string;
  readonly url?: string;
}

export interface ChainWaitingRow {
  readonly addressee: ActorPerson;
  readonly asker: ActorPerson;
  readonly id: string;
  readonly shownAs?: "decide" | "reply" | "tell";
}

export interface Chain extends ChainSummary {
  readonly confirmedLinks: readonly ConfirmedLink[];
  readonly items: readonly EventView[];
  readonly leading: number;
  readonly omitted: number;
  readonly refs: readonly ChainRef[];
  readonly waiting: readonly ChainWaitingRow[];
}
