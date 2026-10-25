import { createFileRoute } from "@tanstack/react-router";
import { chatView, validateChatSearch } from "@/chat/chat-view";
import { ChatPage } from "@/components/chat/chat-page";

export const Route = createFileRoute("/_authed/chat")({
  ssr: false,
  validateSearch: validateChatSearch,
  component: ChatRoute,
});

function ChatRoute() {
  const search = Route.useSearch();
  return <ChatPage view={chatView(search)} workspace={search.workspace} />;
}
