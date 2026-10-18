import type { Thread } from "@avazal/schema/mail";
import type { UseQueryResult } from "@tanstack/react-query";
import { useQueries } from "@tanstack/react-query";
import type { ViewThreads } from "@/mail/command-menu-items";
import { viewThreadsQuery } from "@/mail/mail-queries";
import { INBOX_TABS } from "@/mail/views";

const toViewThreads = (
  results: readonly UseQueryResult<readonly Thread[]>[]
): readonly ViewThreads[] =>
  INBOX_TABS.map((tab, index) => ({
    view: tab.id,
    threads: results[index]?.data ?? [],
  }));

export function useInboxThreads(enabled: boolean) {
  return useQueries({
    queries: INBOX_TABS.map((tab) => ({
      ...viewThreadsQuery(tab.id),
      enabled,
    })),
    combine: toViewThreads,
  });
}
