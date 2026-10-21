import type { InboxPage } from "@avazal/schema/mail";
import type { ThreadDetail, ThreadRow } from "@avazal/schema/mail-ai";
import {
  keepPreviousData,
  type QueryClient,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { isNotFound } from "@/mail/mail-api";
import {
  INBOX_KEY,
  inboxQuery,
  refreshMail,
  threadQuery,
} from "@/mail/mail-queries";
import type { InboxState, ThreadState } from "@/mail/mail-state";
import type { MailView } from "@/mail/mail-view";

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
    return { status: "missing" };
  }
  return failure
    ? { status: "error", error: failure, row }
    : { status: "loading", row };
};

const cachedRow = (
  queryClient: QueryClient,
  threadId: string | null
): ThreadRow | null => {
  if (threadId === null) {
    return null;
  }
  for (const [, page] of queryClient.getQueriesData<InboxPage>({
    queryKey: INBOX_KEY,
  })) {
    const row = page?.threads.find((candidate) => candidate.id === threadId);
    if (row) {
      return row;
    }
  }
  return null;
};

export function useMailData(view: MailView, threadId: string | null) {
  const queryClient = useQueryClient();
  const inbox = useQuery({
    ...inboxQuery(view),
    placeholderData: keepPreviousData,
  });
  const thread = useQuery(threadQuery(threadId));
  const row =
    thread.data === undefined ? cachedRow(queryClient, threadId) : null;
  return {
    inbox: toInboxState(inbox),
    thread: toThreadState(threadId, thread, row),
    retry: () => refreshMail(queryClient),
  };
}
