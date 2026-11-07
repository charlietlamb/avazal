import type {
  ChatFile,
  ChatMessage,
} from "@avazal/schema/chat/messages/message";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { cn } from "@avazal/ui/lib/utils";
import { coversText } from "@/chat/app-content/app-content";
import { appBlocksOf } from "@/chat/app-content/decoders";
import { speakerOf } from "@/chat/chat-directory";
import { isAudioFile } from "@/chat/file-kinds";
import { shownAttachments } from "@/chat/link-unfurls";
import {
  sharedFileIds,
  sharedMessageContent,
  sharedMessageUrl,
} from "@/chat/shared-message-content";
import { taskPreviewsOf } from "@/chat/task-preview";
import { AudioFiles } from "@/components/chat/audio/audio-files";
import { ChatAttachment } from "@/components/chat/chat-attachment";
import { useChatDirectory } from "@/components/chat/chat-context";
import { FileChips } from "@/components/chat/file-chips";
import { LinkScreenshots } from "@/components/chat/link-screenshots";
import { EditedMark } from "@/components/chat/message/edited-mark";
import {
  isMediaFile,
  MessageMedia,
} from "@/components/chat/message/message-media";
import { ReactionPills } from "@/components/chat/reaction-pills";
import { LinkTasks } from "@/components/chat/rich/link-tasks";
import { LinkTitles, linkTitlesOf } from "@/components/chat/rich/link-titles";
import { RichTextView } from "@/components/chat/rich-text";
import { SnippetFile } from "@/components/chat/snippet-file";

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
  !isMediaFile(file) && file.mode === "snippet";

const isChipFile = (file: ChatFile) =>
  !(isMediaFile(file) || isSnippetFile(file) || isAudioFile(file));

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
  const shared = sharedFileIds(attachments);
  const own = {
    ...message,
    files: message.files.filter((file) => !shared.has(file.id)),
  };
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
      <MessageMedia message={own} />
      <AudioFiles files={own.files.filter(isAudioFile)} />
      {own.files.filter(isSnippetFile).map((file) => (
        <SnippetFile file={file} key={file.id} />
      ))}
      <FileChips files={own.files.filter(isChipFile)} />
      {attachments.map((attachment, index) => (
        <ChatAttachment
          attachment={attachment}
          key={`${attachment._tag}:${index}`}
          message={message}
          sourceUrl={sharedMessageUrl(message, attachment)}
        />
      ))}
      {message.reactions.length === 0 ? null : (
        <ReactionPills reactions={message.reactions} />
      )}
    </>
  );
}
