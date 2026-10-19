import type { InboxPage } from "@avazal/schema/mail";
import type { ThreadDetail } from "@avazal/schema/mail-ai";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { isNotFound } from "@/mail/mail-api";
import { inboxQuery, refreshMail, threadQuery } from "@/mail/mail-queries";
import type { InboxState, ThreadState } from "@/mail/mail-state";
import type { MailView } from "@/mail/mail-view";

interface QueryView<Data> {
  readonly data: Data | undefined;
  readonly error: unknown;
  readonly failureCount: number;
}

const toInboxState = ({ data, error }: QueryView<InboxPage>): InboxState => {
  if (data) {
    return { status: "ready", page: data };
  }
  return error ? { status: "error" } : { status: "loading" };
};

export const toThreadState = (
  threadId: string | null,
  { data, error, failureCount }: QueryView<ThreadDetail>
): ThreadState => {
  if (threadId === null) {
    return { status: "closed" };
  }
  if (data) {
    return { status: "ready", detail: data };
  }
  if (isNotFound(error)) {
    return { status: "missing" };
  }
  return error || failureCount > 0
    ? { status: "error" }
    : { status: "loading" };
};

export function useMailData(view: MailView, threadId: string | null) {
  const queryClient = useQueryClient();
  const inbox = useQuery(inboxQuery(view));
  const thread = useQuery(threadQuery(threadId));
  return {
    inbox: toInboxState(inbox),
    thread: toThreadState(threadId, thread),
    retry: () => refreshMail(queryClient),
  };
}
