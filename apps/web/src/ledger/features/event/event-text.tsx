import { Markdown } from "@avazal/ui/components/markdown/markdown";
import type { EventView } from "@/ledger/api/contract/event";
import { SlackText } from "@/ledger/features/event/slack-text";
import { sourceOfEvent } from "@/ledger/features/log/event-source";

export function EventText({
  event,
  text,
}: {
  readonly event: EventView;
  readonly text: string;
}) {
  return sourceOfEvent(event).kind === "slack" ? (
    <SlackText className="text-ink text-sm/5.5" text={text} />
  ) : (
    <div className="wrap-anywhere flex flex-col gap-3 text-ink-body text-sm/5.25">
      <Markdown text={text} />
    </div>
  );
}
