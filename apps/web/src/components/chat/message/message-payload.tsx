import type { ChatFile, ChatMessage } from "@avazal/schema/chat-message";
import type { RichText } from "@avazal/schema/chat-rich-text";
import { cn } from "@avazal/ui/lib/utils";
import { coversText } from "@/chat/app-content/app-content";
import { appBlocksOf } from "@/chat/app-content/decoders";
import { speakerOf } from "@/chat/chat-directory";
import { isImageFile, isVideoFile } from "@/chat/file-kinds";
import { shownAttachments } from "@/chat/link-unfurls";
import {
  sharedMessageContent,
  sharedMessageUrl,
} from "@/chat/shared-message-content";
import { taskPreviewsOf } from "@/chat/task-preview";
import { ChatAttachment } from "@/components/chat/chat-attachment";
import { useChatDirectory } from "@/components/chat/chat-context";
import { FileChips } from "@/components/chat/file-chips";
import { ImageAttachment } from "@/components/chat/image-attachment";
import { ImageGrid } from "@/components/chat/image-grid";
import { LinkScreenshots } from "@/components/chat/link-screenshots";
import { EditedMark } from "@/components/chat/message/edited-mark";
import { ReactionPills } from "@/components/chat/reaction-pills";
import { LinkTasks } from "@/components/chat/rich/link-tasks";
import { LinkTitles, linkTitlesOf } from "@/components/chat/rich/link-titles";
import { RichTextView } from "@/components/chat/rich-text";
import { SnippetFile } from "@/components/chat/snippet-file";
import { VideoAttachment } from "@/components/chat/video-attachment";

const RESTRICTED: Record<"plan" | "ekm", string> = {
  plan: "Hidden by the workspace's plan.",
  ekm: "Hidden by the workspace's key management.",
};

export const hasAppBlocks = (message: ChatMessage) =>
  message.attachments.some(
    (attachment) =>
      attachment._tag === "ProviderBlocks" &&
      (attachment.frame ?? null) === null
  );

const isSnippetFile = (file: ChatFile) =>
  !isImageFile(file) && file.mode === "snippet";

const isChipFile = (file: ChatFile) =>
  !(isImageFile(file) || isVideoFile(file) || isSnippetFile(file));

function MessageImages({ files }: { readonly files: readonly ChatFile[] }) {
  const [only, ...rest] = files;
  if (only === undefined) {
    return null;
  }
  return rest.length === 0 ? (
    <ImageAttachment file={only} />
  ) : (
    <ImageGrid files={files} />
  );
}

const showsContent = (message: ChatMessage) =>
  sharedMessageContent(message).blocks.length > 0 &&
  !(hasAppBlocks(message) && coversText(appBlocksOf(message)));

export const editedInHeader = (message: ChatMessage) =>
  message.editedAt !== null && !showsContent(message);

const withActor = (content: RichText, name: string): RichText => {
  const [first, ...rest] = content.blocks;
  return first?._tag === "Section"
    ? {
        blocks: [
          {
            ...first,
            inlines: [{ _tag: "Text", text: `${name} ` }, ...first.inlines],
          },
          ...rest,
        ],
      }
    : content;
};

export type MessageTone = "default" | "quiet";

export function MessagePayload({
  message,
  tone,
}: {
  readonly message: ChatMessage;
  readonly tone: MessageTone;
}) {
  const { members } = useChatDirectory();
  if (message.restricted !== null) {
    return (
      <p className="text-ink-subtle text-message italic">
        {RESTRICTED[message.restricted]}
      </p>
    );
  }
  const showContent = showsContent(message);
  const content = sharedMessageContent(message);
  const me = message.kind === "me";
  const actor = speakerOf(message.author, members).name;
  const attachments = shownAttachments(message.attachments);
  return (
    <>
      {showContent ? (
        <div className="flex items-baseline gap-1.5">
          <LinkTitles value={linkTitlesOf(attachments)}>
            <LinkTasks
              value={{
                conversation: message.conversationId,
                previews: taskPreviewsOf(attachments),
              }}
            >
              <RichTextView
                className={cn(
                  tone === "quiet" && "text-ink-secondary",
                  me && "text-ink-secondary italic"
                )}
                content={me ? withActor(content, actor) : content}
              />
            </LinkTasks>
          </LinkTitles>
          {message.editedAt === null ? null : (
            <EditedMark at={message.editedAt} />
          )}
        </div>
      ) : null}
      {showContent ? (
        <LinkScreenshots attachments={attachments} content={content} />
      ) : null}
      <MessageImages files={message.files.filter(isImageFile)} />
      {message.files.filter(isVideoFile).map((file) => (
        <VideoAttachment file={file} key={file.id} />
      ))}
      {message.files.filter(isSnippetFile).map((file) => (
        <SnippetFile file={file} key={file.id} />
      ))}
      <FileChips files={message.files.filter(isChipFile)} />
      {attachments.map((attachment, index) => (
        <ChatAttachment
          attachment={attachment}
          conversation={message.conversationId}
          key={`${attachment._tag}:${index}`}
          sourceUrl={sharedMessageUrl(message, attachment)}
        />
      ))}
      {message.reactions.length === 0 ? null : (
        <ReactionPills reactions={message.reactions} />
      )}
    </>
  );
}
