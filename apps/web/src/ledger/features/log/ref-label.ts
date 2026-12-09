import { refLabel } from "@avazal/ledger/schema/subject-label";
import type { EventView } from "@/ledger/api/contract/event";

interface LabelledLink {
  readonly from?: string;
  readonly label?: string;
  readonly to: string;
}

export const linkLabel = (event: EventView, link: LabelledLink) =>
  link.label ?? refLabel(event, { from: link.from ?? event.id, to: link.to });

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
