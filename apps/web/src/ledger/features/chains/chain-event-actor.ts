import type { EventView } from "@/ledger/api/contract/event";
import type { SourceKind } from "@/ledger/api/contract/source";

const SOURCE_NAME: Readonly<Partial<Record<SourceKind, string>>> = {
  github: "GitHub",
  pagerduty: "PagerDuty",
};

const capitalize = (text: string) =>
  `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

export const eventSource = (event: EventView) =>
  event.type.split(".")[0] as SourceKind;

export const eventActorName = (event: EventView) =>
  event.person?.name.split(" ")[0] ??
  SOURCE_NAME[eventSource(event)] ??
  capitalize(eventSource(event));
