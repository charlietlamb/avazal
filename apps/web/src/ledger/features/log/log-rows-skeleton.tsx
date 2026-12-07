import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import type { ReactNode } from "react";
import { sourceOfEvent } from "@/ledger/features/log/event-source";
import { LogChainEventRow } from "@/ledger/features/log/log-chain-event-row";
import { PLACEHOLDER_EVENTS } from "@/ledger/features/log/log-placeholder-events";
import { LogRow } from "@/ledger/features/log/log-row";
import { useLogSearch } from "@/ledger/features/log/use-log-search";

const ignore = () => undefined;

export function LogRowsSkeleton({
  children,
  count = PLACEHOLDER_EVENTS.length,
  label = "Loading older events",
}: {
  readonly children?: ReactNode;
  readonly count?: number;
  readonly label?: string;
}) {
  const { search } = useLogSearch();
  const Row = search.view === "chains" ? LogChainEventRow : LogRow;
  return (
    <SkeletonScope>
      <div
        aria-label={label}
        className="[&_svg_*]:fill-transparent [&_svg_*]:stroke-transparent"
        role="status"
      >
        {children}
        {Array.from({ length: count }, (_, index) => {
          const event = PLACEHOLDER_EVENTS[
            index % PLACEHOLDER_EVENTS.length
          ] as (typeof PLACEHOLDER_EVENTS)[number];
          return (
            <div data-testid="log-row-skeleton" inert key={index}>
              <Row
                event={event}
                onOpen={ignore}
                selected={false}
                source={sourceOfEvent(event)}
              />
            </div>
          );
        })}
      </div>
    </SkeletonScope>
  );
}
