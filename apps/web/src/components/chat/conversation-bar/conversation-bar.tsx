import { ConversationBarRoot } from "@/components/chat/conversation-bar/conversation-bar-root";
import { ConversationBell } from "@/components/chat/conversation-bar/conversation-bell";
import { ConversationMore } from "@/components/chat/conversation-bar/conversation-more";
import { ConversationName } from "@/components/chat/conversation-bar/conversation-name";
import { ConversationNote } from "@/components/chat/conversation-bar/conversation-note";
import { ConversationSource } from "@/components/chat/conversation-bar/conversation-source";
import { ConversationTitle } from "@/components/chat/conversation-bar/conversation-title";
import { ConversationTopic } from "@/components/chat/conversation-bar/conversation-topic";

export const ConversationBar = Object.assign(ConversationBarRoot, {
  Bell: ConversationBell,
  More: ConversationMore,
  Name: ConversationName,
  Note: ConversationNote,
  Source: ConversationSource,
  Title: ConversationTitle,
  Topic: ConversationTopic,
});
