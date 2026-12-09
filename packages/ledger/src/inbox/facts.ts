import type { DateTime } from "effect";
import type { AskId } from "../schema/ids";
import type {
  AskActor,
  AskChain,
  AskKind,
  AskReason,
  Place,
  Resolution,
} from "../schema/inbox";
import type { LedgerEvent } from "../schema/ledger-event";
import type { Finish } from "./finish";
import type { Rating } from "./sensitivity";

export interface OpenAsk {
  readonly addressee: AskActor;
  readonly asker: AskActor;
  readonly event: LedgerEvent;
  readonly id: AskId;
  readonly kind: AskKind;
  readonly openUrl?: string;
  readonly place: Place;
  readonly reason: AskReason;
  readonly title: string;
}

interface Answer {
  readonly by: Resolution;
  readonly event: LedgerEvent;
}

export interface AskFacts {
  readonly afterKeep?: (seq: number, at?: DateTime.Utc) => AskFacts | undefined;
  readonly answer?: Answer;
  readonly ask: OpenAsk;
  readonly chain?: AskChain;
  readonly chainAtAnswer?: AskChain;
  readonly chainSinceAnswer?: AskChain;
  readonly clearFinish?: Finish;
  readonly customerUpdate?: true;
  readonly finish?: Finish;
  readonly rating?: Rating;
  readonly reopened?: LedgerEvent;
  readonly request?: boolean;
  readonly told?: LedgerEvent;
  readonly toldByTeammate?: true;
  readonly unlinkedSeq?: number;
}

export interface InboxMark {
  readonly dismissed?: "not_mine" | "not_ask";
  readonly doneSeq?: number;
  readonly keptAt?: DateTime.Utc;
  readonly keptSeq?: number;
  readonly seenSeq?: number;
  readonly snoozedUntil?: number;
}
