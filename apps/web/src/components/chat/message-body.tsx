import type { ChatFile, ChatMessage } from "@avazal/schema/chat-message";
import { carriesText } from "@/chat/app-content/app-content";
import { appBlocksOf } from "@/chat/app-content/decoders";
import { isImageFile } from "@/chat/file-kinds";
import { ChatAttachment } from "@/components/chat/chat-attachment";
import { FileCard } from "@/components/chat/file-card";
import { ImageAttachment } from "@/components/chat/image-attachment";
import { ReactionPills } from "@/components/chat/reaction-pills";
import { RichTextView } from "@/components/chat/rich-text";
import { SnippetFile } from "@/components/chat/snippet-file";

const RESTRICTED: Record<"plan" | "ekm", string> = {
  plan: "Hidden by the workspace's plan.",
  ekm: "Hidden by the workspace's key management.",
};

export const hasAppBlocks = (message: ChatMessage) =>
  message.attachments.some(
    (attachment) => attachment._tag === "ProviderBlocks"
  );

function MessageFile({ file }: { readonly file: ChatFile }) {
  if (isImageFile(file)) {
    return <ImageAttachment file={file} />;
  }
  return file.mode === "snippet" ? (
    <SnippetFile file={file} />
  ) : (
    <FileCard file={file} />
  );
}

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
    message.content.blocks.length > 0 &&
    !(hasAppBlocks(message) && carriesText(appBlocksOf(message)));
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
      {message.files.map((file) => (
        <MessageFile file={file} key={file.id} />
      ))}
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
