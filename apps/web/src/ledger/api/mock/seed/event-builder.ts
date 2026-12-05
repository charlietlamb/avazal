import type {
  EventChain,
  EventData,
  EventId,
  EventRef,
  EventView,
} from "@/ledger/api/contract/event";
import type { PersonRef } from "@/ledger/api/contract/person";

const ORGANIZATION_ID = "org_autumn";

export interface EventSpec {
  readonly actor?: string;
  readonly at: string;
  readonly chain?: EventChain;
  readonly data?: EventData;
  readonly id: EventId;
  readonly person?: PersonRef;
  readonly refs?: readonly EventRef[];
  readonly sourceId: string;
  readonly subject: string;
  readonly text?: string;
  readonly title: string;
  readonly type: string;
  readonly url?: string;
}

export const buildEvent = (spec: EventSpec, seq: number): EventView => ({
  id: spec.id,
  seq,
  organizationId: ORGANIZATION_ID,
  sourceId: spec.sourceId,
  type: spec.type,
  subject: spec.subject,
  title: spec.title,
  occurredAt: spec.at,
  receivedAt: spec.at,
  timeSource: "provided",
  actor: spec.actor,
  person: spec.person,
  refs: spec.refs ?? [],
  text: spec.text,
  url: spec.url,
  data: spec.data,
  chain: spec.chain,
});

export const ticketRef = (key: string, rel = "about"): EventRef => ({
  to: `linear:${key}`,
  rel,
});
