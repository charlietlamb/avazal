import { CONVERSATION_BAR_BUTTON } from "@/components/chat/conversation-bar/conversation-bar-button";
import { HeaderMoreButton } from "@/components/chat/header-more-button";

export function ConversationMore() {
  return <HeaderMoreButton className={CONVERSATION_BAR_BUTTON} label="More" />;
}
