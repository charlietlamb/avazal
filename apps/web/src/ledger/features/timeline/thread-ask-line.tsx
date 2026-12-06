import type { EventView } from "@/ledger/api/contract/event";
import { channelOf } from "@/ledger/features/log/event-channel";
import { MessageText } from "@/ledger/features/timeline/message-text";
import { ThreadLineHeader } from "@/ledger/features/timeline/thread-line-header";
import { ThreadMarker } from "@/ledger/features/timeline/thread-marker";
import { ThreadPlace } from "@/ledger/features/timeline/thread-place";

export function ThreadAskLine({ event }: { readonly event: EventView }) {
  return (
    <li className="relative mt-1.5 flex gap-3.5 rounded-lg py-3">
      <ThreadMarker event={event} ringed />
      <div className="flex min-w-0 grow basis-0 flex-col gap-1 pt-0.5">
        <ThreadLineHeader event={event} timeClassName="text-ink-secondary">
          asked you <ThreadPlace name={channelOf(event)} />
        </ThreadLineHeader>
        <p className="whitespace-pre-line text-ink text-title/5.75">
          <MessageText text={event.text ?? event.title} />
        </p>
      </div>
    </li>
  );
}
