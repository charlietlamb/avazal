import { cn } from "@avazal/ui/lib/utils";
import type { TriggerWhen } from "@/api/contract/trigger";
import { TriggerSourceIcon } from "@/features/triggers/trigger-source-icon";

export function EventSources({
  events,
  className,
}: {
  readonly className?: string;
  readonly events: readonly TriggerWhen[];
}) {
  const sources = [...new Set(events.map((event) => event.source))];
  return (
    <span className={cn("flex items-center gap-1", className)}>
      {sources.map((source) => (
        <TriggerSourceIcon key={source} kind={source} />
      ))}
    </span>
  );
}
