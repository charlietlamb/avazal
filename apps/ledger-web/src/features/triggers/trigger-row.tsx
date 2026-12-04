import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import type { Trigger } from "@/api/contract/trigger";
import { Tag } from "@/components/tag/tag";
import { EventSources } from "@/features/triggers/event-sources";
import { eventsLabel } from "@/features/triggers/events-label";
import { TriggerRowStatus } from "@/features/triggers/trigger-row-status";
import { TriggerStatusDot } from "@/features/triggers/trigger-status-dot";

export function TriggerRow({ trigger }: { readonly trigger: Trigger }) {
  return (
    <Link
      className={cn(
        "flex h-10 shrink-0 items-center rounded-[7px] px-2 outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4",
        trigger.status === "paused" && "opacity-50"
      )}
      params={{ triggerId: trigger.id }}
      to="/triggers/$triggerId"
    >
      <span className="flex w-5 shrink-0 items-center">
        <TriggerStatusDot status={trigger.status} />
      </span>
      <span className="w-55 shrink-0 truncate font-medium text-ink text-label/4.5">
        {trigger.name}
      </span>
      <span className="flex w-65 shrink-0">
        <Tag size="md">
          <EventSources className="gap-1.25" events={trigger.when} />
          {eventsLabel(trigger.when)}
        </Tag>
      </span>
      <span className="line-clamp-1 min-w-0 grow basis-0 text-ink-muted text-label/4.5">
        {trigger.summary}
      </span>
      <TriggerRowStatus trigger={trigger} />
    </Link>
  );
}
