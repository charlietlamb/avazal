import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import type { Chain } from "@/ledger/api/contract/chain";
import type { EventView } from "@/ledger/api/contract/event";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import { eventPerson } from "@/ledger/features/log/event-person";
import { eventActorName } from "@/ledger/features/timeline/timeline-event-actor";
import { eventPhrase } from "@/ledger/features/timeline/timeline-event-phrase";
import { timelineStamp } from "@/ledger/features/timeline/timeline-time";

export function EventChainStep({
  chain,
  current,
  item,
}: {
  readonly chain: Chain;
  readonly current: boolean;
  readonly item: EventView;
}) {
  const person = eventPerson(item);
  return (
    <Link
      aria-current={current ? "true" : undefined}
      className={cn(
        "flex h-8 shrink-0 cursor-default items-center gap-2.5 rounded-[7px] pr-2 pl-1 text-label/4.5 outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4",
        current && "bg-alpha-4"
      )}
      search={({ view, ...prev }) => ({
        ...prev,
        open: item.id,
        view: view === "chains" ? view : undefined,
      })}
      to="/"
    >
      <div
        className={cn(
          "relative ml-0.5 size-2.25 shrink-0 rounded-full",
          current
            ? "bg-ink"
            : "bg-panel shadow-[inset_0_0_0_1.5px_var(--color-ink-subtle)]"
        )}
      />
      {person ? (
        <PersonAvatar person={person} size={16} />
      ) : (
        <div className="size-4 shrink-0" />
      )}
      <TruncatedText
        className={cn(
          "max-w-40 shrink-0 font-medium",
          current ? "text-ink" : "text-ink-body"
        )}
      >
        {eventActorName(item)}
      </TruncatedText>
      <TruncatedText className="grow basis-0 text-ink-muted">
        {eventPhrase(item, chain.items)
          .map((segment) => segment.text)
          .join(" ")}
      </TruncatedText>
      <div
        className={cn(
          "shrink-0 font-mono text-xs/4",
          current ? "text-ink-muted" : "text-ink-faint"
        )}
      >
        {timelineStamp(item.occurredAt)}
      </div>
    </Link>
  );
}
