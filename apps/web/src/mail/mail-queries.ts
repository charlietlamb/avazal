import type { Tab } from "@avazal/schema/mail-ai";
import { queryOptions, skipToken } from "@tanstack/react-query";
import { fetchInboxPage, fetchThreadDetail, isNotFound } from "@/mail/mail-api";

export const MAIL_KEY = ["mail"] as const;

export const inboxQuery = (tab: Tab) =>
  queryOptions({
    queryKey: [...MAIL_KEY, "inbox", tab],
    queryFn: () => fetchInboxPage(tab),
  });

export const threadQuery = (threadId: string | null) =>
  queryOptions({
    queryKey: [...MAIL_KEY, "thread", threadId],
    queryFn: threadId ? () => fetchThreadDetail(threadId) : skipToken,
    retry: (failures, error) => !isNotFound(error) && failures < 3,
  });
