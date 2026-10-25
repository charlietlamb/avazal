import type { ChatMessage } from "@avazal/schema/chat-message";
import { isImageFile } from "@/chat/file-kinds";
import { ChatAttachment } from "@/components/chat/chat-attachment";
import { FileCard } from "@/components/chat/file-card";
import { ImageAttachment } from "@/components/chat/image-attachment";
import { ReactionPills } from "@/components/chat/reaction-pills";
import { RichTextView } from "@/components/chat/rich-text";

const RESTRICTED: Record<"plan" | "ekm", string> = {
  plan: "Hidden by the workspace's plan.",
  ekm: "Hidden by the workspace's key management.",
};

export const hasAppBlocks = (message: ChatMessage) =>
  message.attachments.some(
    (attachment) => attachment._tag === "ProviderBlocks"
  );

export function MessageBody({
  message,
  quiet = false,
}: {
  readonly message: ChatMessage;
  readonly quiet?: boolean;
}) {
  if (message.restricted !== null) {
    return (
      <p className="text-ink-subtle text-label italic">
        {RESTRICTED[message.restricted]}
      </p>
    );
  }
  const showContent =
    !hasAppBlocks(message) && message.content.blocks.length > 0;
  return (
    <>
      {showContent ? (
        <div className="flex items-baseline gap-1.5">
          <RichTextView
            className={quiet ? "text-ink-secondary" : undefined}
            content={message.content}
          />
          {message.editedAt === null ? null : (
            <span className="shrink-0 text-ink-subtle text-xs">(edited)</span>
          )}
        </div>
      ) : null}
      {message.files.map((file) =>
        isImageFile(file) ? (
          <ImageAttachment file={file} key={file.id} />
        ) : (
          <FileCard file={file} key={file.id} />
        )
      )}
      {message.attachments.map((attachment, index) => (
        <ChatAttachment
          attachment={attachment}
          key={`${attachment._tag}:${index}`}
        />
      ))}
      {message.reactions.length === 0 ? null : (
        <ReactionPills reactions={message.reactions} />
      )}
    </>
  );
}
