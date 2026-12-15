import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { ReactNode } from "react";
import { MessageRef } from "@/components/chat/message-ref/message-ref";
import { RichTextView } from "@/components/chat/rich-text";

export function MessagePreviewCard({
  children,
  content,
}: {
  readonly children: ReactNode;
  readonly content: ChatMessage["content"];
}) {
  return (
    <MessageRef
      className="inset-ring-0 w-96 max-w-full bg-transparent"
      size="compact"
    >
      <MessageRef.Content>
        {children}
        <MessageRef.Body>
          <RichTextView content={content} />
        </MessageRef.Body>
      </MessageRef.Content>
    </MessageRef>
  );
}
