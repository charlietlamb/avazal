import { expect, test } from "bun:test";
import { NO_SIDEBAR_THREADS, THREADS_PAGE } from "@avazal/schema/chat/api/read";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { QueryClient } from "@tanstack/react-query";
import { chatKeys } from "@/chat/data/chat-keys";
import { refreshReads } from "@/chat/data/chat-queries";

const WORKSPACE = "ws" as ChatWorkspaceId;

test("a restored thread list is refreshed along with the counts", async () => {
  const queryClient = new QueryClient();
  const threads = chatKeys.threads(WORKSPACE, THREADS_PAGE * 2);
  const sidebar = chatKeys.sidebar(WORKSPACE);
  queryClient.setQueryData(threads, {
    threads: [],
    conversations: [],
    hasMore: false,
  });
  queryClient.setQueryData(sidebar, { threads: NO_SIDEBAR_THREADS });
  await refreshReads(queryClient, WORKSPACE);
  expect(queryClient.getQueryState(threads)?.isInvalidated).toBe(true);
  expect(queryClient.getQueryState(sidebar)?.isInvalidated).toBe(true);
});
