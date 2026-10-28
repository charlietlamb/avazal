import { createFileRoute, redirect } from "@tanstack/react-router";
import { useCallback } from "react";
import { panesOf } from "@/chat/chat-panes";
import {
  chatProvidersQuery,
  conversationQuery,
  sidebarQuery,
  workspacesQuery,
} from "@/chat/chat-queries";
import { chatView, validateChatSearch } from "@/chat/chat-view";
import { API_SURFACES_BACKEND } from "@/chat/surfaces-backend";
import { bookmarksQuery, pinsQuery } from "@/chat/surfaces-queries";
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
  }),
  loader: async ({ context, deps }) => {
    if (context.session !== "signedIn" || !context.isInitialLoad()) {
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
    const { id, capabilities } = connection.workspace;
    await Promise.all([
      queryClient.prefetchQuery(sidebarQuery(id)),
      ...(deps.conversation === undefined
        ? []
        : [
            queryClient.prefetchQuery(conversationQuery(id, deps.conversation)),
            queryClient.prefetchQuery(
              bookmarksQuery(
                API_SURFACES_BACKEND,
                id,
                deps.conversation,
                capabilities.bookmarks
              )
            ),
            queryClient.prefetchQuery(
              pinsQuery(
                API_SURFACES_BACKEND,
                id,
                deps.conversation,
                capabilities.pins
              )
            ),
          ]),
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
