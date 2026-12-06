import type { EventView } from "@/ledger/api/contract/event";
import type { SourceKind } from "@/ledger/api/contract/source";
import { eventPerson } from "@/ledger/features/log/event-person";
import { capitalize } from "@/ledger/lib/capitalize";
import { isSourceKind } from "@/ledger/queries/compose-chain";

const SOURCE_NAME: Readonly<Partial<Record<SourceKind, string>>> = {
  github: "GitHub",
  pagerduty: "PagerDuty",
};

const WHITESPACE = /\s+/;

export const eventSource = (event: EventView): SourceKind => {
  const prefix = event.type.split(".")[0] ?? "";
  return isSourceKind(prefix) ? prefix : "webhook";
};

const firstName = (event: EventView) => {
  const [first] = eventPerson(event)?.name.trim().split(WHITESPACE) ?? [];
  return first === "" ? undefined : first;
};

export const eventActorName = (event: EventView) =>
  firstName(event) ??
  SOURCE_NAME[eventSource(event)] ??
  capitalize(eventSource(event));
