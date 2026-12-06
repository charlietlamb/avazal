import type { EventView } from "@/ledger/api/contract/event";
import type { ServerOutput } from "@/ledger/api/contract/server-operations";

export type WireEvent = ServerOutput<"work.get">["events"][number];
export type WireLink = ServerOutput<"work.get">["links"][number];

const TIER: Readonly<Record<string, WireLink["tier"]>> = {
  fixes: "verified",
  contains: "verified",
  mentions: "inferred",
};

export const linkOf = (
  event: EventView,
  ref: EventView["refs"][number]
): WireLink => ({
  from: event.id,
  to: ref.to,
  rel: ref.rel,
  tier: TIER[ref.rel] ?? "asserted",
  basis: ref.rel,
});

export const wireEvent = (event: EventView): WireEvent => ({
  id: event.id,
  seq: event.seq,
  organizationId: event.organizationId,
  sourceId: event.sourceId,
  logicalId: event.id,
  type: event.type,
  subject: event.subject,
  title: event.title,
  occurredAt: event.occurredAt,
  receivedAt: event.receivedAt,
  timeSource: "occurred",
  actor: event.actor,
  person: event.person?.id,
  refs: event.refs.map((ref) => linkOf(event, ref)),
  text: event.text,
  url: event.url,
  data: event.data,
});
