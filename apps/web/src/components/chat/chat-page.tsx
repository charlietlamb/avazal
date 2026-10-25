import type { ChatView } from "@/chat/chat-view";
import { useChatData } from "@/chat/use-chat-data";
import { useChatEvents } from "@/chat/use-chat-events";
import { ChatScreen } from "@/components/chat/chat-screen";
import { useSessionUser } from "@/lib/auth-client";
import { useMailEvents } from "@/mail/use-mail-events";

const NO_TABS = [] as const;

export function ChatPage({ view }: { readonly view: ChatView }) {
  const now = useMailEvents();
  const user = useSessionUser();
  const data = useChatData(view);
  useChatEvents(data.connection.data?.workspace.id ?? null);
  return (
    <ChatScreen
      data={data}
      now={now}
      tabs={{ fallback: NO_TABS, storageKey: "avazal:chat-tabs" }}
      user={user}
      view={view}
      withFiles
    />
  );
}
