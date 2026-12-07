import { Markdown } from "@avazal/ui/components/markdown/markdown";
import type { EventView } from "@/ledger/api/contract/event";
import { sourceOfEvent } from "@/ledger/features/log/event-source";
import { MessageText } from "@/ledger/features/timeline/message-text";

export function EventText({
  event,
  text,
}: {
  readonly event: EventView;
  readonly text: string;
}) {
  return sourceOfEvent(event).kind === "slack" ? (
    <p className="wrap-anywhere whitespace-pre-line text-ink-body text-sm/5.25">
      <MessageText text={text} />
    </p>
  ) : (
    <div className="wrap-anywhere flex flex-col gap-3 text-ink-body text-sm/5.25">
      <Markdown text={text} />
    </div>
  );
}
