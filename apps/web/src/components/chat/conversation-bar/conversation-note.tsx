import type { Conversation } from "@avazal/schema/chat/chat";
import { mrkdwnToRichText } from "@avazal/slack/mapping/mrkdwn/mrkdwn";
import { ConversationTopic } from "@/components/chat/conversation-bar/conversation-topic";
import { PreviewText } from "@/components/chat/rich/inline/preview-text";

export function ConversationNote({
  conversation,
}: {
  readonly conversation: Conversation;
}) {
  const note = conversation.topic ?? conversation.purpose;
  return (
    <ConversationTopic>
      {note === null ? null : <PreviewText content={mrkdwnToRichText(note)} />}
    </ConversationTopic>
  );
}
