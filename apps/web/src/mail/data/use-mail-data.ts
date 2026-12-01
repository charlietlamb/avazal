import type { ThreadDetail, ThreadRow } from "@avazal/schema/mail/ai";
import type { InboxPage } from "@avazal/schema/mail/api/inbox";
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { isNotFound } from "@/lib/network/api";
import { inboxQuery, refreshMail, threadQuery } from "@/mail/data/mail-queries";
import type { InboxState, ThreadState } from "@/mail/state/mail-state";
import type { MailView } from "@/mail/state/mail-view";
import { freshestRow } from "@/mail/threads/cached-thread-row";

interface QueryView<Data> {
  readonly data: Data | undefined;
  readonly error: unknown;
  readonly failureReason: unknown;
}

const toInboxState = ({
  data,
  error,
  isPlaceholderData,
}: QueryView<InboxPage> & {
  readonly isPlaceholderData: boolean;
}): InboxState => {
  if (data) {
    return { status: "ready", page: data, pending: isPlaceholderData };
  }
  return error ? { status: "error", error } : { status: "loading" };
};

export const toThreadState = (
  threadId: string | null,
  { data, error, failureReason }: QueryView<ThreadDetail>,
  row: ThreadRow | null
): ThreadState => {
  if (threadId === null) {
    return { status: "closed" };
  }
  if (data) {
    return { status: "ready", detail: data };
  }
  const failure = error ?? failureReason;
  if (isNotFound(failure)) {
    return { status: "missing", row };
  }
  return failure
    ? { status: "error", error: failure, row }
    : { status: "loading", row };
};

export function useMailData(view: MailView, threadId: string | null) {
  const queryClient = useQueryClient();
  const inbox = useQuery({
    ...inboxQuery(view),
    placeholderData: keepPreviousData,
  });
  const thread = useQuery(threadQuery(threadId));
  const row =
    thread.data === undefined && threadId !== null
      ? freshestRow(queryClient, threadId)
      : null;
  return {
    inbox: toInboxState(inbox),
    thread: toThreadState(threadId, thread, row),
    retry: () => refreshMail(queryClient),
  };
}
