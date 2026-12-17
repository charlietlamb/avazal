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
import { API_SAVED_BACKEND } from "@/chat/saved/saved-backend";
import { preferencesQuery } from "@/chat/saved/saved-queries";
import { validateChatSearch } from "@/chat/search/chat-search";
import { API_SURFACES_BACKEND } from "@/chat/surfaces/surfaces-backend";
import { chatHomeSearch } from "@/chat/view/chat-home";
import { panesOf } from "@/chat/view/chat-panes";
import { chatView } from "@/chat/view/chat-view";
import { selectConnection } from "@/chat/workspace/workspace-state";
import { ChatPage } from "@/components/chat/shell/chat-page";
import { deviceCacheReady } from "@/lib/auth/get-session";
import { queryClient } from "@/query-client";
import { forgetUnavailableWorkspaceTabs } from "@/tabs/store/tab-store";
import { agentDirectoryQuery } from "@/tasks/agents/agent-directory";

export const Route = createFileRoute("/w/chat")({
  validateSearch: validateChatSearch,
  loaderDeps: ({ search }) => ({
    workspace: search.workspace,
    conversation: search.conversation,
    thread: search.thread,
    bare: Object.keys(search).length === 0,
  }),
  ssr: false,
  loader: async ({ context, deps, location, preload }) => {
    if (context.session !== "signedIn") {
      return;
    }
    await deviceCacheReady();
    queryClient
      .prefetchQuery(agentDirectoryQuery(API_SURFACES_BACKEND))
      .catch(() => undefined);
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
      preloadChat(queryClient, deps, preload).catch(() => undefined);
      return;
    }
    const providers = queryClient
      .ensureQueryData(chatProvidersQuery)
      .catch(() => undefined);
    const preferences = deps.bare
      ? queryClient
          .ensureQueryData(preferencesQuery(API_SAVED_BACKEND))
          .catch(() => undefined)
      : undefined;
    const workspaces = await queryClient
      .ensureQueryData(workspacesQuery)
      .catch(() => undefined);
    if (workspaces === undefined) {
      await providers;
      return;
    }
    const ids = new Set(workspaces.map(({ workspace }) => workspace.id));
    forgetUnavailableWorkspaceTabs(ids);
    if (deps.workspace !== undefined && !ids.has(deps.workspace)) {
      throw redirect({ to: "/w/chat", search: {}, replace: true });
    }
    const connection = selectConnection(workspaces, deps.workspace);
    if (connection === null) {
      await providers;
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
    const [sidebar, homePreferences] = await Promise.allSettled([
      queryClient.ensureQueryData(sidebarQuery(workspace.id)),
      preferences,
      providers,
      deps.conversation === undefined
        ? null
        : queryClient.ensureQueryData(
            messagesQuery(workspace.id, deps.conversation)
          ),
    ]);
    if (!deps.bare || sidebar.status !== "fulfilled") {
      return;
    }
    const home = chatHomeSearch(
      homePreferences.status === "fulfilled"
        ? (homePreferences.value?.homeChannel ?? null)
        : null,
      sidebar.value.rows
    );
    if (home.conversation !== undefined) {
      throw redirect({
        to: "/w/chat",
        search: home,
        hash: location.hash,
        replace: true,
      });
    }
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
