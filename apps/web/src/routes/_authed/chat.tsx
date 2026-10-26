import { createFileRoute } from "@tanstack/react-router";
import { useCallback } from "react";
import { panesOf } from "@/chat/chat-panes";
import { chatProvidersQuery } from "@/chat/chat-queries";
import { chatView, validateChatSearch } from "@/chat/chat-view";
import { useChatConnectResult } from "@/chat/use-chat-connect-result";
import { ChatPage } from "@/components/chat/chat-page";
import { queryClient } from "@/lib/query-client";

export const Route = createFileRoute("/_authed/chat")({
  ssr: false,
  validateSearch: validateChatSearch,
  loader: ({ context }) =>
    context.session === "signedIn"
      ? Promise.allSettled([queryClient.ensureQueryData(chatProvidersQuery)])
      : undefined,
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
