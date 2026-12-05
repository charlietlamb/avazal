import type { EventView } from "@/ledger/api/contract/event";
import { capitalize } from "@/ledger/lib/capitalize";

const handle = (event: EventView) =>
  event.data?.number === undefined ? event.data?.key : `#${event.data.number}`;

export const eventTitle = (event: EventView) => {
  const ref = handle(event);
  return ref === undefined ? event.title : `${ref} ${event.title}`;
};

export const eventKind = (event: EventView) =>
  capitalize(event.type.split(".").slice(1).join(" ").replaceAll("_", " "));
