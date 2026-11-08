import { ConversationBarRoot } from "@/components/chat/conversation-bar/conversation-bar-root";
import { ConversationBell } from "@/components/chat/conversation-bar/conversation-bell";
import { ConversationMore } from "@/components/chat/conversation-bar/conversation-more";
import { ConversationName } from "@/components/chat/conversation-bar/conversation-name";
import { ConversationTitle } from "@/components/chat/conversation-bar/conversation-title";
import { ConversationTopic } from "@/components/chat/conversation-bar/conversation-topic";

export const ConversationBar = Object.assign(ConversationBarRoot, {
  Bell: ConversationBell,
  More: ConversationMore,
  Name: ConversationName,
  Title: ConversationTitle,
  Topic: ConversationTopic,
});
