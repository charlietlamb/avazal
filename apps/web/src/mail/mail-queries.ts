import {
  type QueryClient,
  queryOptions,
  skipToken,
} from "@tanstack/react-query";
import { fetchLabels } from "@/mail/labels-api";
import { fetchInboxPage, fetchThreadDetail, isNotFound } from "@/mail/mail-api";
import type { MailView } from "@/mail/mail-view";

const MAIL_KEY = ["mail"] as const;
const LABELS_KEY = ["labels"] as const;

export const INBOX_KEY = [...MAIL_KEY, "inbox"] as const;

export const inboxQuery = (view: MailView) =>
  queryOptions({
    queryKey: [...INBOX_KEY, view],
    queryFn: () => fetchInboxPage(view),
  });

export const threadQuery = (threadId: string | null) =>
  queryOptions({
    queryKey: [...MAIL_KEY, "thread", threadId],
    queryFn: threadId ? () => fetchThreadDetail(threadId) : skipToken,
    retry: (failures, error) => !isNotFound(error) && failures < 3,
  });

export const labelsQuery = () =>
  queryOptions({ queryKey: LABELS_KEY, queryFn: fetchLabels });

export const refreshMail = (queryClient: QueryClient) =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: MAIL_KEY }),
    queryClient.invalidateQueries({ queryKey: LABELS_KEY }),
  ]);
