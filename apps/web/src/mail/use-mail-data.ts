import type { InboxPage } from "@avazal/schema/mail";
import type { Tab, ThreadDetail } from "@avazal/schema/mail-ai";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { isNotFound } from "@/mail/mail-api";
import { inboxQuery, MAIL_KEY, threadQuery } from "@/mail/mail-queries";
import type { InboxState, ThreadState } from "@/mail/mail-state";

interface QueryView<Data> {
  readonly data: Data | undefined;
  readonly error: unknown;
}

const toInboxState = ({ data, error }: QueryView<InboxPage>): InboxState => {
  if (data) {
    return { status: "ready", page: data };
  }
  return error ? { status: "error" } : { status: "loading" };
};

const toThreadState = (
  threadId: string | null,
  { data, error }: QueryView<ThreadDetail>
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
  return error ? { status: "error" } : { status: "loading" };
};

export function useMailData(tab: Tab, threadId: string | null) {
  const queryClient = useQueryClient();
  const inbox = useQuery(inboxQuery(tab));
  const thread = useQuery(threadQuery(threadId));
  return {
    inbox: toInboxState(inbox),
    thread: toThreadState(threadId, thread),
    retry: () => queryClient.invalidateQueries({ queryKey: MAIL_KEY }),
  };
}
