import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import type { ReactNode } from "react";
import { sourceOfEvent } from "@/ledger/features/log/event-source";
import {
  LOADING_MORE_ROWS,
  PLACEHOLDER_EVENTS,
} from "@/ledger/features/log/log-placeholder-events";
import { LogRow } from "@/ledger/features/log/log-row";

const ignore = () => undefined;

export function LogRowsSkeleton({
  children,
  count = LOADING_MORE_ROWS,
  label = "Loading older events",
}: {
  readonly children?: ReactNode;
  readonly count?: number;
  readonly label?: string;
}) {
  return (
    <SkeletonScope label={label}>
      {children}
      {Array.from({ length: count }, (_, index) => {
        const event = PLACEHOLDER_EVENTS[
          index % PLACEHOLDER_EVENTS.length
        ] as (typeof PLACEHOLDER_EVENTS)[number];
        return (
          <div data-testid="log-row-skeleton" key={index}>
            <LogRow
              event={event}
              onOpen={ignore}
              selected={false}
              source={sourceOfEvent(event)}
            />
          </div>
        );
      })}
    </SkeletonScope>
  );
}
