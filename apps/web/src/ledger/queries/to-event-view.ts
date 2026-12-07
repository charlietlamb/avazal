import type {
  EventChain,
  EventData,
  EventId,
  EventView,
} from "@/ledger/api/contract/event";
import type { WireEvent } from "@/ledger/api/contract/log";
import type { PersonRef } from "@/ledger/api/contract/person";
import { webUrl } from "@/ledger/lib/web-url";
import { checksUrl } from "@/ledger/queries/checks-url";
import { sharedMessages } from "@/ledger/queries/shared-messages";

const SUGGESTED = "inferred";

const isPrimitive = (value: unknown) =>
  ["string", "number", "boolean"].includes(typeof value);

export const toEventView = (
  event: WireEvent,
  people: ReadonlyMap<string, PersonRef>,
  chains: ReadonlyMap<string, EventChain> = new Map()
): EventView => ({
  id: event.id as EventId,
  seq: event.seq,
  organizationId: event.organizationId,
  sourceId: event.sourceId,
  type: event.type,
  subject: event.subject,
  title: event.title,
  occurredAt: event.occurredAt,
  receivedAt: event.receivedAt,
  timeSource: event.timeSource === "occurred" ? "provided" : "received",
  actor: event.actor,
  person: event.person === undefined ? undefined : people.get(event.person),
  chain: chains.get(event.subject),
  refs: event.refs
    .filter(({ tier }) => tier !== SUGGESTED)
    .map(({ rel, to, label }) => ({ rel, to, label })),
  suggestions: event.refs
    .filter(({ tier }) => tier === SUGGESTED)
    .map(({ from, rel, to, confidence, label }) => ({
      from,
      rel,
      to,
      confidence,
      label,
    })),
  shared: sharedMessages(event.data?.attachments),
  text: event.text,
  url: webUrl(event.url) ?? checksUrl(event.subject, event.data?.sha),
  data: Object.fromEntries(
    Object.entries(event.data ?? {}).filter(([, value]) => isPrimitive(value))
  ) as EventData,
});
