import { cn } from "@avazal/ui/lib/utils";
import { memo } from "react";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import { describeEvent } from "@/ledger/features/log/describe-event";
import { eventPerson } from "@/ledger/features/log/event-person";
import { LogActorAvatar } from "@/ledger/features/log/log-actor-avatar";
import type { LogRowProps } from "@/ledger/features/log/log-row";
import { LogSummary } from "@/ledger/features/log/log-summary";
import { useHoverPrefetch } from "@/ledger/features/log/use-prefetch-event";
import { clockTime } from "@/ledger/lib/format-time";

export const LogChainEventRow = memo(function LogChainEventRow({
  children,
  event,
  expanded,
  member = false,
  source,
  selected,
  onOpen,
}: LogRowProps) {
  const summary = describeEvent(event);
  const person = eventPerson(event);
  const prefetch = useHoverPrefetch(event.id);
  return (
    <button
      aria-expanded={expanded ?? selected}
      className={cn(
        "flex h-8.5 w-full shrink-0 cursor-default items-center gap-1.5 rounded-[7px] pr-2 text-left shadow-[inset_17px_0_0_-16px_var(--color-line-strong)] outline-none transition-colors duration-enter ease-out hover:bg-alpha-4 focus-visible:bg-alpha-4",
        member ? "pl-12" : "pl-8.5",
        selected && "bg-selected hover:bg-selected"
      )}
      onClick={() => onOpen(selected ? undefined : event.id)}
      type="button"
      {...prefetch}
    >
      <LogActorAvatar person={person} />
      <div className="flex min-w-0 grow basis-0 items-center gap-1.5 overflow-clip">
        <TruncatedText className="max-w-40 shrink-0 font-medium text-ink-body text-label/4.5">
          {person?.name.split(" ")[0] ?? source.name}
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
      <div className="shrink-0 font-mono text-ink-subtle text-xs/4">
        {clockTime(event.occurredAt)}
      </div>
    </button>
  );
});
