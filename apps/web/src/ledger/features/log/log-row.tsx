import { cn } from "@avazal/ui/lib/utils";
import { memo, type ReactNode } from "react";
import type { EventView } from "@/ledger/api/contract/event";
import type { SourceSummary } from "@/ledger/api/contract/source";
import { EventActorAvatar } from "@/ledger/components/person-avatar/event-actor-avatar";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import {
  describeEvent,
  type EventSummary,
} from "@/ledger/features/log/describe-event";
import { eventPerson } from "@/ledger/features/log/event-person";
import { useLogChainFocus } from "@/ledger/features/log/log-chain-focus";
import { LogRef } from "@/ledger/features/log/log-ref";
import { LogSummary } from "@/ledger/features/log/log-summary";
import { useHoverPrefetch } from "@/ledger/features/log/use-prefetch-event";
import { clockTime } from "@/ledger/lib/format-time";

export interface LogRowProps {
  readonly children?: ReactNode;
  readonly event: EventView;
  readonly expanded?: boolean;
  readonly onOpen: (id: string | undefined) => void;
  readonly selected: boolean;
  readonly source: SourceSummary;
  readonly summary?: EventSummary;
}

export const LogRow = memo(function LogRow({
  children,
  event,
  expanded,
  source,
  selected,
  onOpen,
  summary = describeEvent(event),
}: LogRowProps) {
  const person = eventPerson(event);
  const actor = person?.name.split(" ")[0] ?? source.name;
  const chainFocus = useLogChainFocus();
  const chainId = event.chain?.id;
  const prefetch = useHoverPrefetch(event.id, chainId);
  const faded =
    chainFocus?.focused !== undefined && chainFocus.focused !== chainId;
  return (
    <button
      aria-expanded={expanded ?? selected}
      className={cn(
        "flex h-8.5 w-full shrink-0 cursor-default items-center rounded-compact px-2 text-left outline-none transition-opacity ease-out hover:bg-alpha-4 focus-visible:bg-alpha-4 max-sm:h-auto max-sm:min-h-8.5 max-sm:items-start max-sm:py-2",
        selected && "bg-selected hover:bg-selected",
        faded
          ? "opacity-35 delay-(--transition-duration-exit) duration-reveal"
          : "duration-enter"
      )}
      onBlur={prefetch.cancel}
      onClick={() => onOpen(selected ? undefined : event.id)}
      onFocus={prefetch.schedule}
      onMouseEnter={() => {
        chainFocus?.focus(chainId);
        prefetch.schedule();
      }}
      onMouseLeave={prefetch.cancel}
      type="button"
    >
      <div
        className={cn(
          "w-13 shrink-0 font-mono text-xs/4 max-sm:w-11 max-sm:pt-px",
          selected ? "text-ink-muted" : "text-ink-faint"
        )}
      >
        {clockTime(event.occurredAt)}
      </div>
      <div className="-mb-1.5 flex min-w-0 grow basis-0 items-center gap-1.5 overflow-clip pb-1.5 max-sm:flex-wrap max-sm:gap-y-1">
        <EventActorAvatar kind={source.kind} person={person} />
        <TruncatedText className="max-w-40 shrink-0 font-medium text-ink text-label/4.5">
          {actor}
        </TruncatedText>
        {summary.verb ? (
          <div className="whitespace-pre text-ink-muted text-label/4.5">
            {summary.verb}
          </div>
        ) : null}
        {summary.parts.map((part) => (
          <LogSummary key={`${part.kind}:${part.text}`} part={part} />
        ))}
        {children}
      </div>
      <LogRef event={event} />
    </button>
  );
});
