import type { EventView, SuggestedRef } from "@/ledger/api/contract/event";

const PULL = /^github:[^/]+\/([^/]+)\/(?:pull|issues)\/(\d+)$/;

export const refLabel = (ref: string) => {
  const pull = PULL.exec(ref);
  return pull ? `${pull[1]}#${pull[2]}` : (ref.split(":").at(-1) ?? ref);
};

export const suggestedTarget = (event: EventView, link: SuggestedRef) =>
  link.from === event.id || link.from === event.subject ? link.to : link.from;

interface Scored {
  readonly confidence?: number | undefined;
}

export const confidenceOf = ({ confidence }: Scored) =>
  confidence === undefined ? undefined : `${Math.round(confidence * 100)}%`;

export const suggestedTitle = (link: Scored) => {
  const percent = confidenceOf(link);
  return percent === undefined
    ? "Suggested link"
    : `Suggested link · ${percent} confidence`;
};
