import { useSuspenseInfiniteQuery } from "@tanstack/react-query";
import type { Person } from "@/ledger/api/contract/person";
import {
  collapseRepeats,
  repeatKey,
} from "@/ledger/features/timeline/collapse-events";
import { useTimelineDays } from "@/ledger/features/timeline/use-timeline-days";
import { personActivityOptions } from "@/ledger/queries/person-activity-queries";

export function usePersonActivity(person: Person) {
  const { data } = useSuspenseInfiniteQuery(personActivityOptions(person));
  const events = data.pages.flatMap((page) => page.items);
  return { events, ...useTimelineDays(collapseRepeats(events, repeatKey)) };
}

export type PersonActivityModel = ReturnType<typeof usePersonActivity>;
