import { createFileRoute, redirect } from "@tanstack/react-router";
import { useCallback } from "react";
import {
  prefetchConversation,
  prefetchWorkspace,
  preloadChat,
  warmOpenedConversation,
  warmWorkspaceOnce,
} from "@/chat/channels/conversation-prefetch";
import { useChatConnectResult } from "@/chat/connect/use-chat-connect-result";
import {
  chatProvidersQuery,
  messagesQuery,
  repliesQuery,
  sidebarQuery,
  workspacesQuery,
} from "@/chat/data/chat-queries";
import { validateChatSearch } from "@/chat/search/chat-search";
import { panesOf } from "@/chat/view/chat-panes";
import { chatView } from "@/chat/view/chat-view";
import { selectConnection } from "@/chat/workspace/workspace-state";
import { ChatPage } from "@/components/chat/shell/chat-page";
import { deviceCacheReady } from "@/lib/auth/get-session";
import { queryClient } from "@/query-client";
import { forgetUnavailableWorkspaceTabs } from "@/tabs/store/tab-store";

export const Route = createFileRoute("/_authed/chat")({
  ssr: false,
  validateSearch: validateChatSearch,
  loaderDeps: ({ search }) => ({
    workspace: search.workspace,
    conversation: search.conversation,
    thread: search.thread,
  }),
  loader: async ({ context, deps, preload }) => {
    if (context.session !== "signedIn") {
      return;
    }
    await deviceCacheReady();
    if (
      deps.workspace !== undefined &&
      deps.conversation !== undefined &&
      deps.thread !== undefined
    ) {
      queryClient
        .prefetchQuery(
          repliesQuery(deps.workspace, deps.conversation, deps.thread)
        )
        .catch(() => undefined);
    }
    if (!preload) {
      warmOpenedConversation(queryClient, deps);
    }
    if (!context.isInitialLoad()) {
      preloadChat(queryClient, deps).catch(() => undefined);
      return;
    }
    const [workspaces] = await Promise.allSettled([
      queryClient.ensureQueryData(workspacesQuery),
      queryClient.ensureQueryData(chatProvidersQuery),
    ]);
    if (workspaces.status !== "fulfilled") {
      return;
    }
    const ids = new Set(workspaces.value.map(({ workspace }) => workspace.id));
    forgetUnavailableWorkspaceTabs(ids);
    if (deps.workspace !== undefined && !ids.has(deps.workspace)) {
      throw redirect({ to: "/chat", search: {}, replace: true });
    }
    const connection = selectConnection(workspaces.value, deps.workspace);
    if (connection === null) {
      return;
    }
    const { workspace } = connection;
    warmWorkspaceOnce(queryClient, workspace);
    prefetchWorkspace(queryClient, workspace.id).catch(() => undefined);
    if (deps.conversation !== undefined) {
      prefetchConversation(queryClient, workspace, deps.conversation).catch(
        () => undefined
      );
    }
    await Promise.allSettled([
      queryClient.ensureQueryData(sidebarQuery(workspace.id)),
      deps.conversation === undefined
        ? null
        : queryClient.ensureQueryData(
            messagesQuery(workspace.id, deps.conversation)
          ),
    ]);
  },
  component: ChatRoute,
});

function ChatRoute() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const clearError = useCallback(() => {
    navigate({
      search: ({ error: _error, ...rest }) => rest,
      replace: true,
    });
  }, [navigate]);
  useChatConnectResult(search.error, clearError);
  return (
    <ChatPage
      panes={panesOf(search)}
      view={chatView(search)}
      workspace={search.workspace}
    />
  );
}
