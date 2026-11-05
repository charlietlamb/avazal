import { createFileRoute, redirect } from "@tanstack/react-router";
import { useCallback } from "react";
import { panesOf } from "@/chat/chat-panes";
import { chatProvidersQuery, workspacesQuery } from "@/chat/chat-queries";
import { validateChatSearch } from "@/chat/chat-search";
import { activityTabOf, chatView } from "@/chat/chat-view";
import {
  prefetchConversation,
  prefetchWorkspace,
  preloadChat,
  warmOpenedConversation,
  warmWorkspaceOnce,
} from "@/chat/conversation-prefetch";
import { useChatConnectResult } from "@/chat/use-chat-connect-result";
import { selectConnection } from "@/chat/workspace-state";
import { ChatPage } from "@/components/chat/chat-page";
import { queryClient } from "@/lib/query-client";
import { forgetUnavailableWorkspaceTabs } from "@/tabs/tab-store";

export const Route = createFileRoute("/_authed/chat")({
  ssr: false,
  validateSearch: validateChatSearch,
  loaderDeps: ({ search }) => ({
    workspace: search.workspace,
    conversation: search.conversation,
    activity: activityTabOf(chatView(search)),
  }),
  loader: async ({ context, deps, preload }) => {
    if (context.session !== "signedIn") {
      return;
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
    await Promise.all([
      prefetchWorkspace(queryClient, workspace.id, deps.activity),
      deps.conversation === undefined
        ? null
        : prefetchConversation(queryClient, workspace, deps.conversation),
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
