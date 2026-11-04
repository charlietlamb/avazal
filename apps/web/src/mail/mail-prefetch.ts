import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import type { MailTarget } from "@/mail/mail-navigation";
import {
  composeListQuery,
  composeQuery,
  inboxQuery,
  scheduledQuery,
  threadQuery,
} from "@/mail/mail-queries";
import { isInFolder, isScheduledView, type MailView } from "@/mail/mail-view";
import { TAB_ORDER } from "@/mail/tabs";

const PREFETCHED_VIEWS: readonly MailView[] = [
  ...TAB_ORDER.map((tab) => ({ tab })),
  { folder: "drafts" },
];

const isView = (target: MailTarget): target is MailView =>
  ["tab", "label", "folder", "scheduled"].some((key) => key in target);

const prefetchView = (queryClient: QueryClient, view: MailView) => {
  if (isScheduledView(view)) {
    return queryClient.prefetchQuery(scheduledQuery());
  }
  if (isInFolder(view, "drafts")) {
    queryClient.prefetchQuery(composeListQuery(true));
  }
  return queryClient.prefetchQuery(inboxQuery(view));
};

export const prefetchTarget = (
  queryClient: QueryClient,
  target: MailTarget
) => {
  if (isView(target)) {
    return prefetchView(queryClient, target);
  }
  if ("thread" in target && target.thread !== undefined) {
    return queryClient.prefetchQuery(threadQuery(target.thread));
  }
  if (
    "compose" in target &&
    target.compose !== undefined &&
    target.compose !== "new"
  ) {
    return queryClient.prefetchQuery(composeQuery(target.compose));
  }
};

export function usePrefetchTabs(ready: boolean) {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (ready) {
      for (const view of PREFETCHED_VIEWS) {
        prefetchView(queryClient, view);
      }
    }
  }, [queryClient, ready]);
}
