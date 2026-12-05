import type { EventChain } from "@/ledger/api/contract/event";
import type { ServerOutput } from "@/ledger/api/contract/server-operations";

type EventWork = NonNullable<ServerOutput<"events.search">["works"]>[number];

export const chainsBySubject = (
  works: readonly EventWork[] = []
): ReadonlyMap<string, EventChain> =>
  new Map(
    works.map((work) => [
      work.subject,
      { id: work.id, key: work.key, title: work.title, state: work.board },
    ])
  );
