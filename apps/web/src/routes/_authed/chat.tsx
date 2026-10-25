import { createFileRoute } from "@tanstack/react-router";
import { panesOf } from "@/chat/chat-panes";
import { chatView, validateChatSearch } from "@/chat/chat-view";
import { ChatPage } from "@/components/chat/chat-page";

export const Route = createFileRoute("/_authed/chat")({
  ssr: false,
  validateSearch: validateChatSearch,
  component: ChatRoute,
});

function ChatRoute() {
  const search = Route.useSearch();
  return (
    <ChatPage
      panes={panesOf(search)}
      view={chatView(search)}
      workspace={search.workspace}
    />
  );
}
